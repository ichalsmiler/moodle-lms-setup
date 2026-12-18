"""Kompilasi sketsa Arduino Uno dengan arduino-cli.

Kode siswa hanya dikompilasi (tidak dijalankan) di server; hasil .hex dijalankan di browser.
Pengaman:
- #include hanya boleh nama header biasa (tanpa folder), supaya isi file server tidak bisa
  dibaca lewat pesan galat atau .incbin.
- Kata kunci berbahaya (incbin, __has_include, #line, _Pragma, asm) ditolak.
- Di Linux, kalau bwrap ada, compiler dijalankan di sandbox tanpa jaringan dan hanya melihat
  folder Arduino + folder sketsa.
- Batas waktu, ukuran kode, jumlah kompilasi bersamaan, dan cache hasil.
"""

import hashlib
import os
import re
import shutil
import subprocess
import tempfile
import threading
from collections import OrderedDict

CLI = os.environ.get("LAB_ARDUINO_CLI", "arduino-cli")
CLI_CONFIG = os.environ.get("LAB_ARDUINO_CONFIG", "")
FQBN = "arduino:avr:uno"
MAX_CODE = 64 * 1024
TIMEOUT = 90
PARALLEL = int(os.environ.get("LAB_COMPILE_PARALLEL", "2"))
USE_BWRAP = os.environ.get("LAB_BWRAP", "auto")

_slots = threading.BoundedSemaphore(PARALLEL)
_cache = OrderedDict()
_cache_lock = threading.Lock()
CACHE_MAX = 300

INCLUDE_RE = re.compile(r'^\s*#\s*include\s*(.*)$', re.M)
HEADER_OK = re.compile(r'^[<"][A-Za-z0-9_.\-]{1,60}\.(h|hpp)[>"]\s*(//.*|/\*.*)?$')
FORBIDDEN = [
    (re.compile(r'incbin', re.I), "incbin"),
    (re.compile(r'__has_include'), "__has_include"),
    (re.compile(r'^\s*#\s*line\b', re.M), "#line"),
    (re.compile(r'_Pragma'), "_Pragma"),
    (re.compile(r'^\s*#\s*pragma\s+GCC\s+(system_header|poison|dependency|push_options|optimize)', re.M), "#pragma GCC"),
    (re.compile(r'\b(__asm__|asm)\b'), "asm"),
    (re.compile(r'^\s*#\s*(import|include_next)\b', re.M), "#import/#include_next"),
]


class CompileError(Exception):
    pass


def check_code(code):
    if len(code.encode("utf-8")) > MAX_CODE:
        raise CompileError("Kode terlalu panjang (maksimal 64 KB).")
    if "%:" in code or "??=" in code:
        raise CompileError("Digraf/trigraf preprocessor (%: atau ??=) tidak diizinkan.")
    # Satukan baris lanjutan dan buang komentar, supaya "# /*x*/ include" juga terperiksa.
    flat = code.replace("\\\r\n", "").replace("\\\n", "")
    flat = re.sub(r'/\*.*?\*/', ' ', flat, flags=re.S)
    flat = re.sub(r'//[^\n]*', '', flat)
    for rx, name in FORBIDDEN:
        if rx.search(flat):
            raise CompileError(f"Kode memakai '{name}', yang tidak diizinkan di Lab Arduino.")
    for m in INCLUDE_RE.finditer(flat):
        arg = m.group(1).strip()
        if not HEADER_OK.match(arg):
            raise CompileError(f"Baris #include {arg} tidak diizinkan. Pakai nama header saja, misalnya #include <Servo.h>.")
    for rx, name in FORBIDDEN:
        if rx.search(code):
            raise CompileError(f"Kode memakai '{name}', yang tidak diizinkan di Lab Arduino.")


def _clean_output(text, sketch_dir):
    """Ganti path folder sementara dengan nama file sketsa, buang baris yang tidak penting."""
    # Path folder sementara (bisa berisi spasi) diganti: ".../sketch/sketch.ino" -> "sketch.ino".
    text = re.sub(r'(?m)(^|[\s(\'"])[^\n\'"]*?[\\/]sketch[\\/](?=sketch\.ino)', r'\1', text)
    for d in {sketch_dir, os.path.realpath(sketch_dir)}:
        text = text.replace(d + os.sep, "").replace(d.replace("\\", "/") + "/", "").replace(d, "")
    lines = []
    for line in text.splitlines():
        low = line.strip().lower()
        if not low or low.startswith("used platform") or low.startswith("used library") or low.startswith("arduino:avr"):
            continue
        if "error during build" in low and lines:
            continue
        lines.append(line.rstrip())
    out = "\n".join(lines).strip()
    return out[:8000]


def _bwrap_prefix(sketch_dir):
    if os.name != "posix" or USE_BWRAP == "0":
        return []
    bw = shutil.which("bwrap")
    if not bw:
        if USE_BWRAP == "1":
            raise CompileError("Sandbox kompilasi (bwrap) tidak tersedia di server.")
        return []
    data = os.environ.get("LAB_ARDUINO_DATA", "/opt/arduino")
    args = [bw, "--unshare-all", "--die-with-parent", "--new-session",
            "--ro-bind", "/usr", "/usr", "--proc", "/proc", "--dev", "/dev", "--tmpfs", "/tmp"]
    for p in ("/bin", "/lib", "/lib64", "/sbin"):
        if os.path.islink(p):
            args += ["--symlink", os.readlink(p), p]
        elif os.path.isdir(p):
            args += ["--ro-bind", p, p]
    args += ["--ro-bind", data, data, "--bind", sketch_dir, sketch_dir]
    if CLI_CONFIG:
        args += ["--ro-bind", CLI_CONFIG, CLI_CONFIG]
    args += ["--setenv", "HOME", sketch_dir, "--chdir", sketch_dir, "--"]
    return args


def compile_sketch(code):
    """Kembalikan dict: ok, hex (kalau berhasil), output (pesan compiler), size."""
    if not isinstance(code, str):
        raise CompileError("Kode tidak valid.")
    check_code(code)
    key = hashlib.sha256(code.encode("utf-8")).hexdigest()
    with _cache_lock:
        if key in _cache:
            _cache.move_to_end(key)
            return dict(_cache[key], cached=True)

    if not _slots.acquire(timeout=60):
        raise CompileError("Server sedang sibuk mengompilasi. Coba lagi beberapa detik lagi.")
    try:
        work = tempfile.mkdtemp(prefix="lab-")
        try:
            sketch_dir = os.path.join(work, "sketch")
            os.makedirs(sketch_dir)
            with open(os.path.join(sketch_dir, "sketch.ino"), "w", encoding="utf-8", newline="\n") as f:
                f.write(code)
            out_dir = os.path.join(sketch_dir, "build-out")
            cmd = [CLI]
            if CLI_CONFIG:
                cmd += ["--config-file", CLI_CONFIG]
            cmd += ["compile", "--fqbn", FQBN, "--no-color", "--warnings", "default",
                    "--build-path", os.path.join(sketch_dir, "build"), "--output-dir", out_dir, sketch_dir]
            cmd = _bwrap_prefix(sketch_dir) + cmd
            try:
                p = subprocess.run(cmd, capture_output=True, text=True, timeout=TIMEOUT,
                                   encoding="utf-8", errors="replace")
            except subprocess.TimeoutExpired:
                raise CompileError("Kompilasi terlalu lama dan dihentikan.")
            output = _clean_output((p.stdout or "") + "\n" + (p.stderr or ""), sketch_dir)
            hex_path = os.path.join(out_dir, "sketch.ino.hex")
            if p.returncode == 0 and os.path.exists(hex_path):
                with open(hex_path, encoding="ascii") as f:
                    result = {"ok": True, "hex": f.read(), "output": output}
                m = re.search(r'uses (\d+) bytes .*?Maximum is (\d+)', output)
                if m:
                    result["size"] = int(m.group(1))
            else:
                result = {"ok": False, "output": output or "Kompilasi gagal."}
        finally:
            shutil.rmtree(work, ignore_errors=True)
    finally:
        _slots.release()

    with _cache_lock:
        _cache[key] = result
        while len(_cache) > CACHE_MAX:
            _cache.popitem(last=False)
    return result
