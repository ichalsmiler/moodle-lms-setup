// Web Worker (module): menjalankan kode Python siswa dengan Pyodide (di browser, bukan di server).
let pyodide = null;

self.onmessage = async (e) => {
  const msg = e.data;
  if (msg.type === 'init') {
    try {
      const mod = await import(msg.base + 'pyodide.mjs');
      pyodide = await mod.loadPyodide({ indexURL: msg.base });
      self.postMessage({ type: 'ready' });
    } catch (err) {
      self.postMessage({ type: 'fail', error: String(err) });
    }
    return;
  }
  if (msg.type === 'run') {
    const lines = Array.isArray(msg.lines) ? msg.lines
      : (msg.stdin === '' ? [] : msg.stdin.replace(/\r/g, '').split('\n'));
    let out = '';
    let inputUsed = 0;
    // Mode interaktif (halaman Coba): keluaran ditulis apa adanya (prompt input() tanpa baris baru tetap tampil),
    // jawaban siswa ikut ditampilkan, dan kalau jawaban habis program berhenti dengan perluInput = true.
    // Halaman Kerjakan memakai mode biasa supaya keluaran untuk tes guru tidak berubah.
    const interaktif = !!msg.interaktif;
    let perluInput = false;
    if (interaktif) {
      const dec = new TextDecoder();
      const tulis = (buf) => { out += dec.decode(buf, { stream: true }); return buf.length; };
      pyodide.setStdout({ write: tulis });
      pyodide.setStderr({ write: tulis });
    } else {
      pyodide.setStdout({ batched: (s) => { out += s + '\n'; } });
      pyodide.setStderr({ batched: (s) => { out += s + '\n'; } });
    }
    pyodide.setStdin({ stdin: () => {
      if (inputUsed < lines.length) {
        const baris = lines[inputUsed++];
        if (interaktif) out += baris + '\n';
        return baris + '\n';
      }
      if (interaktif) perluInput = true;
      return null;
    } });
    let error = null;
    const ns = pyodide.globals.get('dict')();
    ns.set('__name__', '__main__');
    try {
      pyodide.runPython(msg.code, { globals: ns, filename: 'main.py' });
    } catch (err) {
      error = bersihkan(String(err.message || err));
    } finally {
      ns.destroy();
      if (interaktif) {
        try { pyodide.runPython('import sys\nsys.stdout.flush()\nsys.stderr.flush()'); } catch (e) { /* abaikan */ }
      }
    }
    if (perluInput && error && /EOFError/.test(error)) error = null;
    else perluInput = false;
    self.postMessage({ type: 'done', id: msg.id, out, error, perluInput });
  }
};

// Buang baris traceback internal Pyodide supaya siswa melihat baris kodenya sendiri.
function bersihkan(text) {
  const lines = text.split('\n');
  const keep = [];
  let skip = false;
  for (const line of lines) {
    if (/^\s+File "\/lib\/python|^\s+File "<frozen|_pyodide/.test(line)) { skip = true; continue; }
    if (skip && /^\s{4}/.test(line)) { continue; }
    skip = false;
    keep.push(line);
  }
  let s = keep.join('\n').trim();
  return s;
}
