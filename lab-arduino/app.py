"""Lab Arduino: rakit rangkaian dan jalankan kode Arduino Uno di browser.

Siswa masuk dengan akun LMS (lmsnew). Server hanya mengompilasi kode (arduino-cli);
program .hex dijalankan oleh emulator AVR (avr8js) di browser siswa.
Tugas yang ditandai guru sebagai "Lab Arduino" (plugin Moodle local_kka) bisa dikerjakan
dan dikumpulkan dari sini: kode, rangkaian, dan gambar rangkaian masuk ke Assignment Moodle.
"""

import base64
import json
import os
import secrets
import sqlite3
import threading
import time
from datetime import datetime, timedelta, timezone
from functools import wraps
from zoneinfo import ZoneInfo

from flask import Flask, abort, g, jsonify, redirect, render_template, request, url_for
from markupsafe import Markup
from werkzeug.middleware.proxy_fix import ProxyFix
from werkzeug.security import check_password_hash

from compiler import CompileError, compile_sketch
from moodle import Moodle, MoodleError

MOODLE_URL = os.environ.get("LAB_MOODLE_URL", "http://172.16.32.156")
MOODLE_SERVICE = os.environ.get("LAB_MOODLE_SERVICE", "kka")
LMS_PUBLIC_URL = os.environ.get("LAB_LMS_PUBLIC_URL", "https://newlms.sman2makassar.sch.id").rstrip("/")
SEKOLAH = os.environ.get("LAB_SEKOLAH", "SMAN 2 Makassar")
DB_PATH = os.environ.get("LAB_DB", "/var/lib/lab-arduino/lab.db")
DEV = os.environ.get("LAB_DEV") == "1"  # hanya untuk uji di laptop: tanpa login
DEV_TOKEN = os.environ.get("LAB_DEV_TOKEN", "")  # uji di laptop: token Moodle siswa uji (opsional)
try:
    TZ = ZoneInfo(os.environ.get("LAB_TZ", "Asia/Makassar"))
except Exception:  # Windows tanpa paket tzdata (uji di laptop): WITA = UTC+8
    TZ = timezone(timedelta(hours=8))
SESSION_IDLE = 12 * 3600
COOKIE = "lab_sid"
COMPILE_PER_MIN = 15
# Admin Lab: admin situs Moodle, ditambah username di LAB_ADMINS (dipisah koma), misalnya guru.
ADMINS = {u.strip().lower() for u in os.environ.get("LAB_ADMINS", "").split(",") if u.strip()}
# Akun admin khusus Lab (tidak lewat Moodle, karena Moodle menolak membuat token untuk admin situs).
# Password disimpan sebagai hash (werkzeug) di LAB_ADMIN_HASH; kosong = akun ini mati.
LOCAL_ADMIN_USER = os.environ.get("LAB_ADMIN_USER", "admin").strip().lower()
LOCAL_ADMIN_HASH = os.environ.get("LAB_ADMIN_HASH", "").strip()

app = Flask(__name__)
app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1)
app.config["MAX_CONTENT_LENGTH"] = 6 * 1024 * 1024  # kiriman tugas memuat gambar rangkaian
MAX_PROJECT = 512 * 1024
MAX_IMAGE = 3 * 1024 * 1024
moodle = Moodle(MOODLE_URL, service=MOODLE_SERVICE)

_rate = {}
_rate_lock = threading.Lock()


# ---------- Sesi ----------

def db():
    if "db" not in g:
        g.db = sqlite3.connect(DB_PATH, timeout=10)
        g.db.row_factory = sqlite3.Row
        g.db.execute(
            "CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, token TEXT, userid INTEGER,"
            " fullname TEXT, csrf TEXT, created INTEGER, last INTEGER)"
        )
        cols = {r[1] for r in g.db.execute("PRAGMA table_info(sessions)")}
        if "admin" not in cols:
            g.db.execute("ALTER TABLE sessions ADD COLUMN admin INTEGER NOT NULL DEFAULT 0")
        g.db.execute("CREATE TABLE IF NOT EXISTS pengaturan (kunci TEXT PRIMARY KEY, nilai TEXT)")
    return g.db


def pengaturan(kunci, bawaan=None):
    row = db().execute("SELECT nilai FROM pengaturan WHERE kunci = ?", (kunci,)).fetchone()
    if not row:
        return bawaan
    try:
        return json.loads(row["nilai"])
    except ValueError:
        return bawaan


def simpan_pengaturan(kunci, nilai):
    db().execute("INSERT INTO pengaturan (kunci, nilai) VALUES (?, ?)"
                 " ON CONFLICT(kunci) DO UPDATE SET nilai = excluded.nilai", (kunci, json.dumps(nilai)))
    db().commit()


def contoh_sembunyi():
    """Id contoh proyek yang disembunyikan admin dari siswa."""
    v = pengaturan("contoh_sembunyi", [])
    return [x for x in v if isinstance(x, str)] if isinstance(v, list) else []


@app.teardown_appcontext
def close_db(_exc):
    conn = g.pop("db", None)
    if conn is not None:
        conn.close()


def current_session():
    if DEV:
        return {"id": "dev", "token": DEV_TOKEN, "userid": 0, "fullname": "Mode uji", "csrf": "dev",
                "admin": os.environ.get("LAB_DEV_ADMIN", "1") == "1"}
    sid = request.cookies.get(COOKIE)
    if not sid:
        return None
    row = db().execute("SELECT * FROM sessions WHERE id = ?", (sid,)).fetchone()
    now = int(time.time())
    if not row or now - row["last"] > SESSION_IDLE:
        if row:
            end_session(sid)
        return None
    if now - row["last"] > 300:
        db().execute("UPDATE sessions SET last = ? WHERE id = ?", (now, sid))
        db().commit()
    return row


def end_session(sid):
    db().execute("DELETE FROM sessions WHERE id = ?", (sid,))
    db().execute("DELETE FROM sessions WHERE last < ?", (int(time.time()) - SESSION_IDLE,))
    db().commit()


def login_required(view):
    @wraps(view)
    def wrapped(*args, **kwargs):
        g.sess = current_session()
        if not g.sess:
            if request.path.startswith("/api/"):
                return jsonify(ok=False, message="Sesi habis. Masuk lagi.", relogin=True), 401
            return redirect(url_for("index"))
        return view(*args, **kwargs)
    return wrapped


def admin_required(view):
    @login_required
    @wraps(view)
    def wrapped(*args, **kwargs):
        if not g.sess["admin"]:
            if request.path.startswith("/api/"):
                return jsonify(ok=False, message="Hanya admin."), 403
            abort(404)
        return view(*args, **kwargs)
    return wrapped


def rate_ok(key):
    now = time.time()
    with _rate_lock:
        hits = [t for t in _rate.get(key, []) if now - t < 60]
        if len(hits) >= COMPILE_PER_MIN:
            _rate[key] = hits
            return False
        hits.append(now)
        _rate[key] = hits
        if len(_rate) > 5000:
            for k in [k for k, v in _rate.items() if not v or now - v[-1] > 60]:
                _rate.pop(k, None)
        return True


def ws(function, **params):
    """Panggil Moodle dengan token sesi; kalau token ditolak, sesi diakhiri."""
    if not g.sess["token"] and not DEV:
        raise MoodleError("Akun admin Lab tidak terhubung ke LMS, jadi tidak punya tugas. "
                          "Masuk dengan akun LMS untuk mengerjakan tugas.", "notoken")
    try:
        return moodle.call(g.sess["token"], function, **params)
    except MoodleError as e:
        if e.errorcode in ("invalidtoken", "accessexception") and not DEV:
            end_session(g.sess["id"])
        raise


@app.errorhandler(MoodleError)
def moodle_error(e):
    if request.path.startswith("/api/"):
        return jsonify(ok=False, message=str(e), relogin=e.errorcode == "invalidtoken"), 502
    if e.errorcode == "invalidtoken":
        return redirect(url_for("index"))
    return render_template("galat.html", pesan=str(e)), 502


@app.errorhandler(404)
def tidak_ada(_e):
    return render_template("galat.html", pesan="Halaman atau tugas tidak ditemukan."), 404


@app.after_request
def headers(resp):
    resp.headers.setdefault("X-Content-Type-Options", "nosniff")
    resp.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
    resp.headers.setdefault("Referrer-Policy", "same-origin")
    return resp


# ---------- Format ----------

HARI = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"]
BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"]


def tanggal(ts, jam=True, tahun=True):
    if not ts:
        return ""
    d = datetime.fromtimestamp(ts, TZ)
    s = f"{HARI[d.weekday()]}, {d.day} {BULAN[d.month - 1]}"
    if tahun:
        s += f" {d.year}"
    if jam:
        s += f", {d:%H.%M}"
    return s


def lms_html(html):
    """HTML dari Moodle: arahkan tautan alamat LAN ke alamat publik LMS."""
    return Markup((html or "").replace(MOODLE_URL, LMS_PUBLIC_URL))


def rapikan(angka):
    angka = angka.strip()
    for sep in (",00", ".00"):
        if angka.endswith(sep):
            return angka[: -len(sep)]
    return angka


def nilai_singkat(grade):
    """'90,00 / 100,00' -> ('90', '100')."""
    if "/" in grade:
        a, b = grade.split("/", 1)
        return rapikan(a), rapikan(b)
    return rapikan(grade), ""


def keadaan(t):
    """Label status tugas: (teks, kelas css)."""
    now = time.time()
    if t["status"] == "submitted":
        return ("Sudah dinilai", "ok") if t["graded"] else ("Menunggu nilai guru", "netral")
    if not t["canedit"]:
        return "Ditutup", "bahaya"
    due = t["duedate"]
    if due and due < now:
        return "Terlambat", "bahaya"
    if due and due - now <= 3 * 86400:
        sisa = int((due - now) // 86400)
        return ("Deadline hari ini" if sisa == 0 else f"Deadline {sisa} hari lagi"), "amber"
    if t["status"] in ("draft", "reopened") and t["timemodified"]:
        return ("Dibuka lagi oleh guru" if t["status"] == "reopened" else "Draf tersimpan"), "info"
    return "Belum dikerjakan", "netral"


app.jinja_env.filters["tanggal"] = tanggal
app.jinja_env.globals.update(keadaan=keadaan, nilai_singkat=nilai_singkat)


@app.context_processor
def inject():
    sess = getattr(g, "sess", None)
    return {"nama": sess["fullname"] if sess else "", "csrf": sess["csrf"] if sess else "",
            "admin": bool(sess and sess["admin"]), "LMS": LMS_PUBLIC_URL, "SEKOLAH": SEKOLAH, "DEV": DEV}


# ---------- Halaman ----------

@app.get("/")
def index():
    if current_session():
        return redirect(url_for("lab"))
    return render_template("masuk.html")


@app.post("/masuk")
def masuk():
    username = request.form.get("username", "").strip()
    password = request.form.get("password", "")
    if not username or not password:
        return render_template("masuk.html", galat="Isi username dan password.", username=username), 400
    if LOCAL_ADMIN_HASH and username.lower() == LOCAL_ADMIN_USER:
        if not rate_ok("masuk-admin:" + (request.remote_addr or "")):
            return render_template("masuk.html", galat="Terlalu banyak percobaan. Tunggu satu menit.", username=username), 429
        if not check_password_hash(LOCAL_ADMIN_HASH, password):
            return render_template("masuk.html", galat="Username atau password tidak cocok.", username=username), 401
        token = ""
        info = {"userid": 0, "fullname": "Admin Lab"}
        admin = True
    else:
        try:
            token = moodle.login(username, password)
            info = moodle.call(token, "core_webservice_get_site_info")
        except MoodleError as e:
            return render_template("masuk.html", galat=str(e), username=username), 401
        admin = bool(info.get("userissiteadmin")) or str(info.get("username", "")).lower() in ADMINS
    sid = secrets.token_urlsafe(32)
    now = int(time.time())
    db().execute(
        "INSERT INTO sessions (id, token, userid, fullname, csrf, created, last, admin) VALUES (?,?,?,?,?,?,?,?)",
        (sid, token, info["userid"], info["fullname"], secrets.token_urlsafe(24), now, now, int(admin)),
    )
    db().commit()
    resp = redirect(url_for("lab"))
    resp.set_cookie(COOKIE, sid, max_age=SESSION_IDLE, httponly=True, samesite="Lax", secure=request.is_secure)
    return resp


@app.post("/keluar")
def keluar():
    sid = request.cookies.get(COOKIE)
    if sid and not DEV:
        end_session(sid)
    resp = redirect(url_for("index"))
    resp.delete_cookie(COOKIE)
    return resp


@app.get("/lab")
@login_required
def lab():
    return render_template("lab.html", tugas=None, sembunyi=contoh_sembunyi())


@app.get("/admin/contoh")
@admin_required
def admin_contoh():
    return render_template("admin.html", sembunyi=contoh_sembunyi())


@app.post("/api/admin/contoh")
@admin_required
def api_admin_contoh():
    if request.headers.get("X-CSRF") != g.sess["csrf"]:
        return jsonify(ok=False, message="Sesi tidak cocok. Muat ulang halaman."), 403
    body = request.get_json(silent=True) or {}
    ids = body.get("sembunyi")
    if not isinstance(ids, list) or len(ids) > 200 or not all(
            isinstance(x, str) and 0 < len(x) <= 40 and x.replace("-", "").isalnum() for x in ids):
        return jsonify(ok=False, message="Data tidak valid."), 400
    simpan_pengaturan("contoh_sembunyi", sorted(set(ids)))
    return jsonify(ok=True)


@app.get("/tugas")
@login_required
def daftar_tugas():
    tasks = ws("local_kka_get_tasks", kind="arduino")
    perlu = [t for t in tasks if t["status"] != "submitted"]
    sudah = [t for t in tasks if t["status"] == "submitted"]
    perlu.sort(key=lambda t: (not t["canedit"], t["duedate"] or 2**40))
    sudah.sort(key=lambda t: -(t["timemodified"] or 0))
    return render_template("tugas.html", perlu=perlu, sudah=sudah)


@app.get("/tugas/<int:cmid>")
@login_required
def tugas(cmid):
    try:
        data = ws("local_kka_get_task", cmid=cmid, kind="arduino")
    except MoodleError as e:
        if e.errorcode in ("err_notkka", "invalidrecord", "nopermissions", "requireloginerror", "invalidparameter"):
            abort(404)
        raise
    t = data["summary"]
    info = {
        "cmid": cmid,
        "canedit": bool(t["canedit"]),
        "status": t["status"],
        "timemodified": t["timemodified"],
        "project": data["code"] if data["hascode"] else "",
        "starter": data["starter"],
        "statement": bool(data["submissionstatement"]),
    }
    return render_template("lab.html", tugas=t, info=info, sembunyi=contoh_sembunyi(), intro=lms_html(data["intro"]),
                           feedback=lms_html(t["feedback"]), statement=lms_html(data["submissionstatement"]))


@app.post("/api/tugas/<int:cmid>/simpan")
@login_required
def simpan_tugas(cmid):
    if request.headers.get("X-CSRF") != g.sess["csrf"]:
        return jsonify(ok=False, message="Sesi tidak cocok. Muat ulang halaman."), 403
    body = request.get_json(silent=True) or {}
    code = body.get("code")
    project = body.get("project")
    image = body.get("image") or ""
    if not isinstance(code, str) or not isinstance(project, dict) or not isinstance(image, str):
        return jsonify(ok=False, message="Data kiriman tidak lengkap."), 400
    project_json = json.dumps(project, ensure_ascii=False, separators=(",", ":"))
    if len(project_json.encode("utf-8")) > MAX_PROJECT:
        return jsonify(ok=False, message="Rangkaian terlalu besar untuk dikirim."), 400
    if image:
        try:
            png = base64.b64decode(image, validate=True)
        except ValueError:
            png = b""
        if not png.startswith(b"\x89PNG\r\n\x1a\n") or len(png) > MAX_IMAGE:
            image = ""  # gambar rusak/terlalu besar: kirim tanpa gambar
    hasil = ws("local_kka_save_arduino", cmid=cmid, code=code, project=project_json, image=image,
               submit=bool(body.get("submit")), acceptstatement=bool(body.get("acceptstatement")))
    if hasil.get("ok"):
        hasil["waktu"] = tanggal(hasil.get("timemodified") or time.time(), tahun=False)
    return jsonify(hasil)


@app.post("/api/compile")
@login_required
def api_compile():
    if request.headers.get("X-CSRF") != g.sess["csrf"]:
        return jsonify(ok=False, output="Sesi tidak cocok. Muat ulang halaman."), 403
    if not rate_ok(g.sess["id"]):
        return jsonify(ok=False, output="Terlalu sering mengompilasi. Tunggu sebentar."), 429
    body = request.get_json(silent=True) or {}
    try:
        result = compile_sketch(body.get("code", ""))
    except CompileError as e:
        return jsonify(ok=False, output=str(e))
    return jsonify(result)


if __name__ == "__main__":
    app.run(debug=True, port=5055)
