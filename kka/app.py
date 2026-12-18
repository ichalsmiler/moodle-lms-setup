"""Web KKA: latihan Python yang terkumpul ke Assignment Moodle.

Siswa masuk dengan akun LMS (token Moodle disimpan di sesi server, password tidak disimpan).
Kode dijalankan di browser (Pyodide); server hanya meneruskan ke Moodle.
"""

import os
import secrets
import sqlite3
import time
from datetime import datetime
from functools import wraps
from zoneinfo import ZoneInfo

from flask import Flask, abort, g, jsonify, redirect, render_template, request, url_for
from markupsafe import Markup
from werkzeug.middleware.proxy_fix import ProxyFix

from contoh import CONTOH
from moodle import Moodle, MoodleError

MOODLE_URL = os.environ.get("KKA_MOODLE_URL", "http://172.16.32.156")
LMS_PUBLIC_URL = os.environ.get("KKA_LMS_PUBLIC_URL", "https://newlms.sman2makassar.sch.id").rstrip("/")
SEKOLAH = os.environ.get("KKA_SEKOLAH", "SMAN 2 Makassar")
DB_PATH = os.environ.get("KKA_DB", "/var/lib/kka/kka.db")
TZ = ZoneInfo(os.environ.get("KKA_TZ", "Asia/Makassar"))
SESSION_IDLE = 12 * 3600
COOKIE = "kka_sid"

app = Flask(__name__)
app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1)
app.config["MAX_CONTENT_LENGTH"] = 512 * 1024
moodle = Moodle(MOODLE_URL)

HARI = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"]
BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"]


# ---------- Sesi (SQLite) ----------

def db():
    if "db" not in g:
        g.db = sqlite3.connect(DB_PATH, timeout=10)
        g.db.row_factory = sqlite3.Row
        g.db.execute(
            "CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, token TEXT, userid INTEGER,"
            " fullname TEXT, csrf TEXT, created INTEGER, last INTEGER)"
        )
    return g.db


@app.teardown_appcontext
def close_db(_exc):
    conn = g.pop("db", None)
    if conn is not None:
        conn.close()


def current_session():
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


def ws(function, **params):
    """Panggil Moodle dengan token sesi; kalau token ditolak, sesi diakhiri."""
    try:
        return moodle.call(g.sess["token"], function, **params)
    except MoodleError as e:
        if e.errorcode in ("invalidtoken", "accessexception"):
            end_session(g.sess["id"])
        raise


@app.errorhandler(MoodleError)
def moodle_error(e):
    if request.path.startswith("/api/"):
        return jsonify(ok=False, message=str(e), relogin=e.errorcode == "invalidtoken"), 502
    if e.errorcode == "invalidtoken":
        return redirect(url_for("index"))
    return render_template("galat.html", pesan=str(e)), 502


@app.after_request
def headers(resp):
    resp.headers.setdefault("X-Content-Type-Options", "nosniff")
    resp.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
    resp.headers.setdefault("Referrer-Policy", "same-origin")
    return resp


# ---------- Format ----------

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


def nilai_singkat(grade):
    """'90,00 / 100,00' -> ('90', '100')."""
    if "/" in grade:
        a, b = grade.split("/", 1)
        return rapikan(a), rapikan(b)
    return rapikan(grade), ""


def rapikan(angka):
    angka = angka.strip()
    for sep in (",00", ".00"):
        if angka.endswith(sep):
            return angka[: -len(sep)]
    return angka


def keadaan(t):
    """Label status untuk kartu latihan: (teks, kelas css)."""
    now = time.time()
    if t["status"] == "submitted":
        if t["graded"]:
            return "Sudah dinilai", "ok"
        return "Menunggu nilai guru", "netral"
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
app.jinja_env.globals.update(LMS=LMS_PUBLIC_URL, SEKOLAH=SEKOLAH, keadaan=keadaan, nilai_singkat=nilai_singkat)


@app.context_processor
def inject():
    sess = getattr(g, "sess", None)
    return {"nama": sess["fullname"] if sess else "", "csrf": sess["csrf"] if sess else ""}


# ---------- Halaman ----------

@app.get("/")
def index():
    if current_session():
        return redirect(url_for("coba"))
    return render_template("masuk.html")


@app.post("/masuk")
def masuk():
    username = request.form.get("username", "").strip()
    password = request.form.get("password", "")
    if not username or not password:
        return render_template("masuk.html", galat="Isi username dan password.", username=username), 400
    try:
        token = moodle.login(username, password)
        info = moodle.call(token, "core_webservice_get_site_info")
    except MoodleError as e:
        return render_template("masuk.html", galat=str(e), username=username), 401
    sid = secrets.token_urlsafe(32)
    now = int(time.time())
    db().execute(
        "INSERT INTO sessions (id, token, userid, fullname, csrf, created, last) VALUES (?,?,?,?,?,?,?)",
        (sid, token, info["userid"], info["fullname"], secrets.token_urlsafe(24), now, now),
    )
    db().commit()
    resp = redirect(url_for("coba"))
    resp.set_cookie(COOKIE, sid, max_age=SESSION_IDLE, httponly=True, samesite="Lax", secure=request.is_secure)
    return resp


@app.post("/keluar")
def keluar():
    sid = request.cookies.get(COOKIE)
    if sid:
        end_session(sid)
    resp = redirect(url_for("index"))
    resp.delete_cookie(COOKIE)
    return resp


@app.get("/coba")
@login_required
def coba():
    """Coba Python: editor bebas dengan contoh pengenalan, tidak dikumpulkan ke LMS."""
    return render_template("coba.html", contoh=CONTOH)


@app.get("/latihan")
@login_required
def daftar():
    tasks = ws("local_kka_get_tasks")
    mapel = {}
    for t in tasks:
        mapel[t["courseid"]] = t["coursename"]
    pilih = request.args.get("mapel", type=int)
    if pilih in mapel:
        tasks = [t for t in tasks if t["courseid"] == pilih]
    perlu = [t for t in tasks if t["status"] != "submitted"]
    sudah = [t for t in tasks if t["status"] == "submitted"]
    perlu.sort(key=lambda t: (not t["canedit"], t["duedate"] or 2**40))
    sudah.sort(key=lambda t: -(t["timemodified"] or 0))
    terdekat = next((t for t in perlu if t["canedit"]), None)
    return render_template("beranda.html", perlu=perlu, sudah=sudah, mapel=mapel, pilih=pilih, terdekat=terdekat)


@app.get("/latihan/<int:cmid>")
@login_required
def latihan(cmid):
    try:
        data = ws("local_kka_get_task", cmid=cmid)
    except MoodleError as e:
        if e.errorcode in ("err_notkka", "invalidrecord", "nopermissions", "requireloginerror"):
            abort(404)
        raise
    t = data["summary"]
    intro = lms_html(data["intro"])
    if t["status"] == "submitted":
        return render_template("hasil.html", t=t, intro=intro, kode=data["code"],
                               feedback=lms_html(t["feedback"]))
    kode = data["code"] if data["hascode"] else data["starter"]
    return render_template("kerjakan.html", t=t, intro=intro, kode=kode, tests=data["tests"],
                           statement=lms_html(data["submissionstatement"]))


@app.post("/api/latihan/<int:cmid>/simpan")
@login_required
def simpan(cmid):
    if request.headers.get("X-CSRF") != g.sess["csrf"]:
        return jsonify(ok=False, message="Sesi tidak cocok. Muat ulang halaman."), 403
    body = request.get_json(silent=True) or {}
    code = body.get("code", "")
    if not isinstance(code, str):
        abort(400)
    hasil = ws("local_kka_save", cmid=cmid, code=code,
               testsummary=str(body.get("testsummary", ""))[:200],
               submit=bool(body.get("submit")), acceptstatement=bool(body.get("acceptstatement")))
    if hasil.get("ok"):
        hasil["waktu"] = tanggal(hasil.get("timemodified") or time.time(), tahun=False)
    return jsonify(hasil)


@app.errorhandler(404)
def tidak_ada(_e):
    return render_template("galat.html", pesan="Latihan tidak ditemukan atau bukan Latihan KKA."), 404


if __name__ == "__main__":
    app.run(debug=True)
