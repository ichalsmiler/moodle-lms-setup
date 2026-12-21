// Halaman Lab Arduino: editor kode, kanvas rangkaian, kompilasi, simulasi, Serial Monitor.
import { AVRRunner, FREQ } from './avr.js?v=15';
import { Simulation } from './sim.js?v=15';
import { CircuitEditor } from './editor.js?v=15';
import { PARTS, PALETTE, formatOhm } from './parts.js?v=15';
import { EXAMPLES, cloneExample } from './examples.js?v=15';

const $ = (s) => document.querySelector(s);
const CSRF = document.querySelector('meta[name=csrf]').content;
const BASE = document.querySelector('meta[name=base]').content;
// Mode tugas: data tugas dari server (lihat app.py, rute /tugas/<cmid>).
const TUGAS = (() => { const el = $('#data-tugas'); return el ? JSON.parse(el.textContent) : null; })();
const CONTOH = JSON.parse(document.getElementById('data-contoh')?.textContent || '{"sembunyi":[]}');
const STORE = TUGAS ? 'lab-arduino:tugas:' + TUGAS.cmid : 'lab-arduino:proyek';
const BLANK_CODE = 'void setup() {\n  // dijalankan sekali saat mulai\n}\n\nvoid loop() {\n  // diulang terus\n}\n';

// ---------- Proyek ----------
function validProject(p) {
  return !!(p && p.circuit && Array.isArray(p.circuit.parts) && Array.isArray(p.circuit.wires) && typeof p.code === 'string');
}
function parseProject(text) {
  try {
    const p = JSON.parse(text);
    if (validProject(p)) { p.circuit.parts = p.circuit.parts.filter((x) => PARTS[x.type]); return p; }
  } catch (e) { /* bukan JSON */ }
  return null;
}
function blankProject(code) {
  return {
    nama: TUGAS ? '' : 'Proyek baru',
    code: code || BLANK_CODE,
    circuit: { parts: [{ id: 'uno1', type: 'uno', x: 0, y: 0, rot: 0, props: {} }], wires: [] },
  };
}
// Proyek awal tugas dari guru: isi .arduino.json (rangkaian + kode) atau kode C++ saja.
function starterProject() {
  const s = (TUGAS.starter || '').trim();
  if (s.startsWith('{')) { const p = parseProject(s); if (p) return p; }
  return blankProject(s ? TUGAS.starter : '');
}
function loadProject() {
  const local = parseProject(localStorage.getItem(STORE) || 'null');
  if (!TUGAS) return local || (CONTOH.sembunyi.includes(EXAMPLES[0].id) && !CONTOH.admin ? blankProject() : cloneExample(0));
  const server = TUGAS.project ? parseProject(TUGAS.project) : null;
  if (!TUGAS.canedit) return server || local || starterProject();
  // Pakai yang paling baru: draf di browser ini atau draf yang tersimpan di LMS.
  if (local && (!server || (local.savedAt || 0) > TUGAS.timemodified * 1000)) return local;
  return server || starterProject();
}
let project = loadProject();
let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    project.code = cm.getValue();
    project.savedAt = Date.now();
    try { localStorage.setItem(STORE, JSON.stringify(project)); } catch (e) { /* penyimpanan penuh/diblokir */ }
    $('#status-simpan').textContent = TUGAS ? (TUGAS.canedit ? 'Tersimpan di browser, belum dikirim ke LMS' : '') : 'Tersimpan di browser ini';
  }, 600);
  if (!TUGAS || TUGAS.canedit) $('#status-simpan').textContent = 'Menyimpan…';
}

// ---------- Editor kode ----------
const cm = window.CodeMirror.fromTextArea($('#kode'), {
  mode: 'text/x-c++src', lineNumbers: true, indentUnit: 2, tabSize: 2, matchBrackets: true,
  autoCloseBrackets: true, extraKeys: { 'Ctrl-Enter': () => run(), 'Ctrl-S': () => { save(); return false; } },
});
cm.setValue(project.code);
cm.on('change', () => { clearErrorMarks(); save(); });
// Siswa harus mengetik sendiri: tempel (Ctrl+V, menu klik kanan) dan seret-lepas teks ke editor ditolak.
// Admin tetap boleh menempel. Contoh proyek dan kode awal tugas dimuat lewat setValue, jadi tidak terpengaruh.
if (!CONTOH.admin) {
  cm.on('beforeChange', (_cm, change) => {
    if (change.origin === 'paste' || change.origin === 'drop') {
      change.cancel();
      toast('Menempel kode tidak diizinkan. Ketik kodenya sendiri.');
    }
  });
  cm.on('drop', (_cm, e) => { e.preventDefault(); });
}
if ($('#nama-proyek')) {
  $('#nama-proyek').value = project.nama || 'Proyek tanpa nama';
  $('#nama-proyek').addEventListener('input', (e) => { project.nama = e.target.value; save(); });
}
if (TUGAS && TUGAS.canedit) {
  $('#status-simpan').textContent = TUGAS.timemodified ? 'Draf terakhir dari LMS' : '';
}

let errorLines = [];
function clearErrorMarks() {
  for (const l of errorLines) cm.removeLineClass(l, 'background', 'baris-galat');
  errorLines = [];
}
function markErrors(text) {
  clearErrorMarks();
  const re = /sketch\.ino:(\d+):(\d+)?:?\s*(fatal )?error/g;
  let m;
  while ((m = re.exec(text))) {
    const h = cm.getLineHandle(+m[1] - 1);
    if (h) { cm.addLineClass(h, 'background', 'baris-galat'); errorLines.push(h); }
  }
  if (errorLines.length) cm.scrollIntoView({ line: cm.getLineNumber(errorLines[0]), ch: 0 }, 80);
}

// ---------- Kanvas ----------
const editor = new CircuitEditor($('#kanvas'), project.circuit, {
  onChange(kind) {
    if (sim) {
      for (const p of project.circuit.parts) if (!sim.rt[p.id]) sim.rt[p.id] = {};
      if (kind === 'topologi') sim.invalidate(); else sim.solve(null);
    }
    recordHistory(kind);
    updatePinInfo();
    save();
  },
  onSelect: renderProps,
  onPress(id, down) {
    if (!sim) return;
    sim.rt[id].pressed = down;
    sim.invalidate();
  },
  onStatus(t) { $('#petunjuk').textContent = t || petunjukDasar; },
});
const petunjukDasar = $('#petunjuk').textContent;
requestAnimationFrame(() => editor.fit());

// ---------- Panel Komponen (cari + kelompok, seperti KANVAS) ----------
const KOMPONEN = {
  uno: ['Papan', 'ATmega328P, 14 pin digital, 6 analog'],
  breadboard: ['Papan', 'Setengah ukuran, 30 kolom, rel + dan −'],
  resistor: ['Dasar', 'Hambatan 100 Ω sampai 10 kΩ'],
  led: ['Keluaran', '6 warna, pasang dengan resistor'],
  rgb: ['Keluaran', 'Katoda atau anoda bersama'],
  buzzer: ['Keluaran', 'Buzzer pasif, berbunyi dengan tone()'],
  servo: ['Keluaran', 'Sudut 0–180°, library Servo'],
  seg7: ['Tampilan', 'Seven segment 1 digit'],
  lcd: ['Tampilan', 'LCD 16×2 karakter, I2C 0x27/0x3F'],
  button: ['Masukan', 'Push button, klik untuk menekan'],
  pot: ['Masukan', 'Hambatan putar, dibaca analogRead()'],
  ldr: ['Sensor', 'Modul sensor cahaya, keluaran AO'],
  ultrasonic: ['Sensor', 'HC-SR04, jarak 2–400 cm'],
  dht: ['Sensor', 'Suhu dan kelembapan DHT11/DHT22'],
};
const KELOMPOK = ['Semua', 'Papan', 'Dasar', 'Keluaran', 'Tampilan', 'Masukan', 'Sensor'];
const daftarKomponen = PALETTE.filter((t) => PARTS[t]).map((t) => ({ type: t, title: PARTS[t].title, grup: KOMPONEN[t]?.[0] || 'Dasar', ket: KOMPONEN[t]?.[1] || '' }));
const palette = $('#palet');
const panelKomponen = $('#panel-komponen');
const cariKomponen = $('#cari-komponen');
let kelompokAktif = 'Semua';
$('#jumlah-komponen').textContent = `(${daftarKomponen.length} jenis)`;
for (const k of KELOMPOK) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'chip';
  b.textContent = k;
  b.setAttribute('aria-pressed', String(k === kelompokAktif));
  b.addEventListener('click', () => {
    kelompokAktif = k;
    $('#kategori').querySelectorAll('.chip').forEach((c) => c.setAttribute('aria-pressed', String(c === b)));
    isiDaftarKomponen();
  });
  $('#kategori').appendChild(b);
}
function isiDaftarKomponen() {
  const q = cariKomponen.value.trim().toLowerCase();
  palette.innerHTML = '';
  const cocok = daftarKomponen.filter((k) => (kelompokAktif === 'Semua' || k.grup === kelompokAktif)
    && (!q || (k.title + ' ' + k.ket + ' ' + k.grup).toLowerCase().includes(q)));
  for (const k of cocok) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'kartu-komponen';
    b.setAttribute('role', 'listitem');
    b.innerHTML = `<span class="kk-atas"><b></b><span class="tag"></span></span><span class="kk-ket"></span>`;
    b.querySelector('b').textContent = k.title;
    b.querySelector('.tag').textContent = k.grup;
    b.querySelector('.kk-ket').textContent = k.ket;
    b.addEventListener('click', () => tambahKomponen(k.type));
    palette.appendChild(b);
  }
  if (!cocok.length) palette.innerHTML = '<p class="kecil redup kosong-kecil">Tidak ada komponen yang cocok.</p>';
}
isiDaftarKomponen();
cariKomponen.addEventListener('input', isiDaftarKomponen);
cariKomponen.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); palette.querySelector('.kartu-komponen')?.click(); }
});
function tambahKomponen(type) {
  tutupPanel();
  if (type === 'uno' && project.circuit.parts.some((p) => p.type === 'uno')) {
    toast('Rangkaian sudah punya Arduino Uno. Simulasi hanya menjalankan satu Uno.');
    return;
  }
  editor.addPart(type);
}

// Panel lepas di kiri kanvas (Komponen, Kabel): hanya satu yang terbuka.
const PANEL_ALAT = { 'panel-komponen': '#tambah-komponen', 'panel-kabel': '#alat-kabel' };
function bukaPanel(id) {
  for (const [pid, btn] of Object.entries(PANEL_ALAT)) {
    const buka = pid === id;
    $('#' + pid).hidden = !buka;
    $(btn).setAttribute('aria-expanded', String(buka));
    $(btn).classList.toggle('aktif', buka);
  }
  if (id === 'panel-komponen') { cariKomponen.value = ''; isiDaftarKomponen(); cariKomponen.focus(); }
}
function tutupPanel() { bukaPanel(null); }
$('#tambah-komponen').addEventListener('click', () => (panelKomponen.hidden ? bukaPanel('panel-komponen') : tutupPanel()));
$('#alat-kabel').addEventListener('click', () => ($('#panel-kabel').hidden ? bukaPanel('panel-kabel') : tutupPanel()));
document.querySelectorAll('[data-tutup]').forEach((b) => b.addEventListener('click', tutupPanel));
document.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('.panel-lepas, .alat-kiri')) tutupPanel();
  if (!e.target.closest('.menu-lepas')) tutupMenuFile();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && (!panelKomponen.hidden || !$('#panel-kabel').hidden)) { tutupPanel(); e.stopPropagation(); }
}, true);

// Warna kabel baru (panel Kabel).
const WARNA_KABEL = [[null, 'Bergiliran'], ['#222222', 'Hitam'], ['#d62828', 'Merah'], ['#1d9b4c', 'Hijau'], ['#2a6fdb', 'Biru'],
  ['#e67700', 'Oranye'], ['#e6b800', 'Kuning'], ['#7048e8', 'Ungu'], ['#ffffff', 'Putih']];
for (const [c, nama] of WARNA_KABEL) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'warna' + (c === null ? ' warna-auto aktif' : '');
  if (c) b.style.background = c;
  b.title = nama;
  b.setAttribute('aria-label', 'Warna kabel ' + nama);
  b.addEventListener('click', () => {
    editor.wireColor = c;
    $('#warna-kabel').querySelectorAll('.warna').forEach((x) => x.classList.toggle('aktif', x === b));
  });
  $('#warna-kabel').appendChild(b);
}

// Catatan teks di kanvas.
$('#alat-catatan').addEventListener('click', () => {
  tutupPanel();
  editor.addPart('catatan');
  requestAnimationFrame(() => { const t = $('#properti textarea'); if (t) { t.focus(); t.select(); } });
});

// Zoom.
$('#perbesar').addEventListener('click', () => editor.zoom(1.2));
$('#perkecil').addEventListener('click', () => editor.zoom(1 / 1.2));
$('#pas-layar').addEventListener('click', () => editor.fit());

// Jumlah pin Arduino yang tersambung kabel.
function updatePinInfo() {
  const uno = project.circuit.parts.find((p) => p.type === 'uno');
  const pins = new Set();
  if (uno) for (const w of project.circuit.wires) for (const e of [w.a, w.b]) if (e.part === uno.id) pins.add(e.pin.replace(/^GND\.\d/, 'GND'));
  const el = $('#info-pin');
  el.textContent = 'Pin Arduino terhubung: ' + pins.size;
  el.title = [...pins].join(', ');
}

// ---------- Urungkan / ulangi (rangkaian) ----------
// Kode punya urungkan sendiri (Ctrl+Z di editor kode); ini untuk perubahan di kanvas.
const hist = { undo: [], redo: [], snap: '', kind: '', at: 0 };
function resetHistory() {
  hist.undo = []; hist.redo = []; hist.snap = JSON.stringify(project.circuit); hist.kind = '';
  updateUndoButtons();
}
function recordHistory(kind) {
  const now = JSON.stringify(project.circuit);
  if (now === hist.snap) return;
  // Geser slider / ketik catatan berturut-turut dihitung satu langkah.
  const gabung = kind === 'properti' && hist.kind === 'properti' && Date.now() - hist.at < 1000;
  if (!gabung) { hist.undo.push(hist.snap); if (hist.undo.length > 100) hist.undo.shift(); }
  hist.redo = [];
  hist.snap = now; hist.kind = kind; hist.at = Date.now();
  updateUndoButtons();
}
function updateUndoButtons() {
  $('#urung').disabled = !hist.undo.length;
  $('#ulang').disabled = !hist.redo.length;
}
function applyCircuit(json) {
  hist.snap = json; hist.kind = '';
  project.circuit = JSON.parse(json);
  editor.setCircuit(project.circuit, false);
  if (sim) {
    sim.circuit = project.circuit;
    for (const p of project.circuit.parts) if (!sim.rt[p.id]) sim.rt[p.id] = {};
    sim.invalidate();
  }
  updatePinInfo();
  updateUndoButtons();
  save();
}
function undo() { if (hist.undo.length) { hist.redo.push(hist.snap); applyCircuit(hist.undo.pop()); } }
function redo() { if (hist.redo.length) { hist.undo.push(hist.snap); applyCircuit(hist.redo.pop()); } }
$('#urung').addEventListener('click', undo);
$('#ulang').addEventListener('click', redo);
resetHistory();
updatePinInfo();
function renderProps(sel) {
  const box = $('#properti');
  box.innerHTML = '';
  if (!sel) { box.hidden = true; return; }
  box.hidden = false;
  if (sel.kind === 'wire') {
    const w = project.circuit.wires.find((x) => x.id === sel.id);
    box.innerHTML = `<h3>Kabel</h3><div class="baris-warna">${['#222222', '#d62828', '#1d9b4c', '#2a6fdb', '#e67700', '#e6b800', '#7048e8', '#ffffff']
      .map((c) => `<button type="button" class="warna${c === w.color ? ' aktif' : ''}" data-c="${c}" style="background:${c}" aria-label="Warna ${c}"></button>`).join('')}</div>
      <p class="kecil">Seret titik di kabel untuk mengatur arahnya. Klik dua kali titik belok untuk menghapusnya.</p>
      <div class="aksi"><button type="button" class="tombol biasa kecil" id="luruskan">Luruskan</button><button type="button" class="tombol biasa kecil" id="hapus">Hapus kabel</button></div>`;
    box.querySelectorAll('.warna').forEach((b) => b.addEventListener('click', () => { editor.setWireColor(w.id, b.dataset.c); renderProps(sel); }));
    box.querySelector('#hapus').addEventListener('click', () => editor.removeSelected());
    box.querySelector('#luruskan').addEventListener('click', () => editor.straightenWire(w.id));
    return;
  }
  const p = project.circuit.parts.find((x) => x.id === sel.id);
  if (!p) { box.hidden = true; return; }
  const def = PARTS[p.type];
  let html = `<h3>${def.title}</h3>`;
  for (const pr of def.props || []) {
    const v = p.props[pr.key];
    if (pr.type === 'select') {
      html += `<label>${pr.label}<select data-k="${pr.key}">${pr.options.map((o) =>
        `<option value="${o}"${String(o) === String(v) ? ' selected' : ''}>${pr.format ? pr.format(o) : o}</option>`).join('')}</select></label>`;
    } else if (pr.type === 'range') {
      html += `<label>${pr.label}: <b data-out="${pr.key}">${v}</b><input type="range" data-k="${pr.key}" min="${pr.min}" max="${pr.max}" value="${v}"></label>`;
    } else if (pr.type === 'text') {
      html += `<label>${pr.label}<textarea data-k="${pr.key}" rows="4" maxlength="${pr.max || 140}"></textarea></label>`;
    }
  }
  if (p.type === 'button') html += '<p class="kecil">Saat simulasi berjalan, klik dan tahan tombol untuk menekannya.</p>';
  if (def.wheel) html += '<p class="kecil">Bisa juga: arahkan mouse ke komponen lalu putar roda mouse.</p>';
  html += '<div class="aksi"><button type="button" class="tombol biasa kecil" id="putar">Putar (R)</button><button type="button" class="tombol biasa kecil" id="hapus">Hapus (Del)</button></div>';
  box.innerHTML = html;
  for (const t of box.querySelectorAll('textarea[data-k]')) t.value = p.props[t.dataset.k] || '';
  box.querySelectorAll('[data-k]').forEach((inp) => {
    inp.addEventListener('input', () => {
      const pr = def.props.find((x) => x.key === inp.dataset.k);
      const val = pr.type === 'range' || typeof pr.options?.[0] === 'number' ? +inp.value : inp.value;
      const out = box.querySelector(`[data-out="${inp.dataset.k}"]`);
      if (out) out.textContent = val;
      editor.setProp(p.id, inp.dataset.k, val);
    });
  });
  box.querySelector('#putar').addEventListener('click', () => editor.rotateSelected());
  box.querySelector('#hapus').addEventListener('click', () => editor.removeSelected());
}

document.addEventListener('keydown', (e) => {
  const t = e.target;
  if (t.closest('.CodeMirror') || /INPUT|SELECT|TEXTAREA/.test(t.tagName)) return;
  if (e.key === 'Delete' || e.key === 'Backspace') { editor.removeSelected(); e.preventDefault(); }
  else if (e.key === 'r' || e.key === 'R') editor.rotateSelected();
  else if (e.key === 'Escape') editor.cancelWire();
});

// Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y untuk rangkaian (di luar editor kode dan kolom isian).
document.addEventListener('keydown', (e) => {
  const t = e.target;
  if (!(e.ctrlKey || e.metaKey) || t.closest('.CodeMirror') || /INPUT|SELECT|TEXTAREA/.test(t.tagName)) return;
  const k = e.key.toLowerCase();
  if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
  else if ((k === 'z' && e.shiftKey) || k === 'y') { e.preventDefault(); redo(); }
  else if (k === 'enter') { e.preventDefault(); run(); }
});

// ---------- Panel kode, Serial, Soal, tema ----------
// Panel kode di kanan bisa ditutup (tombol Kode di bilah atas membukanya lagi). Pilihan diingat di browser.
const labEl = $('main.lab');
const KODE_KEY = 'lab-arduino:kode';
function ingat(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* abaikan */ } }
function baca(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function setKode(buka) {
  labEl.classList.toggle('tanpa-kode', !buka);
  $('#tombol-kode').setAttribute('aria-pressed', String(buka));
  ingat(KODE_KEY, buka ? '1' : '0');
  requestAnimationFrame(() => { if (buka) cm.refresh(); editor.applyView(); });
}
$('#tombol-kode').addEventListener('click', () => setKode(labEl.classList.contains('tanpa-kode')));
$('#kode-tutup').addEventListener('click', () => setKode(false));
// Layar sempit: panel kode menutupi kanvas, jadi bawaan tertutup.
setKode(baca(KODE_KEY) ? baca(KODE_KEY) === '1' : window.innerWidth > 900);

const serialEl = $('#serial');
let serialDitutup = false; // ditutup sendiri oleh siswa: jangan dibuka otomatis lagi
function setSerial(buka) {
  serialEl.hidden = !buka;
  $('#tombol-serial').setAttribute('aria-pressed', String(buka));
  if (buka) {
    $('#tombol-serial .titik-baru').hidden = true;
    const out = $('#serial-keluaran');
    out.scrollTop = out.scrollHeight;
  }
  requestAnimationFrame(() => editor.applyView());
}
$('#tombol-serial').addEventListener('click', () => { const b = serialEl.hidden; if (!b) serialDitutup = true; setSerial(b); });
$('#serial-tutup').addEventListener('click', () => { serialDitutup = true; setSerial(false); });

if ($('#soal')) {
  const soal = $('#soal');
  const setSoal = (buka) => {
    soal.hidden = !buka;
    $('#tombol-soal').setAttribute('aria-pressed', String(buka));
    if (buka && labEl.classList.contains('tanpa-kode')) setKode(true);
    requestAnimationFrame(() => cm.refresh());
  };
  setSoal(!soal.hidden);
  $('#tombol-soal').addEventListener('click', () => setSoal(soal.hidden));
  $('#soal-tutup').addEventListener('click', () => setSoal(false));
}

$('#tema').addEventListener('click', () => {
  const gelap = document.documentElement.classList.toggle('gelap');
  ingat('lab-arduino:tema', gelap ? 'gelap' : 'terang');
});

// ---------- Serial Monitor ----------
const serialOut = $('#serial-keluaran');
let serialBuf = '';
let serialFlush = false;
function serialAppend(text) {
  serialBuf += text;
  if (!serialFlush) {
    serialFlush = true;
    requestAnimationFrame(() => {
      serialFlush = false;
      // Data Serial pertama: buka Serial Monitor (kecuali siswa sudah menutupnya), atau beri titik di tombol.
      if (serialEl.hidden) {
        if (!serialDitutup) setSerial(true); else $('#tombol-serial .titik-baru').hidden = false;
      }
      serialOut.textContent = (serialOut.textContent + serialBuf).slice(-20000);
      serialBuf = '';
      if ($('#gulir-otomatis').checked) serialOut.scrollTop = serialOut.scrollHeight;
    });
  }
}
$('#serial-bersih').addEventListener('click', () => { serialOut.textContent = ''; });
$('#serial-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const inp = $('#serial-masukan');
  if (!runner) { toast('Jalankan simulasi dulu.'); return; }
  runner.serialWrite(inp.value + ($('#serial-akhir').value || ''));
  inp.value = '';
});

// ---------- Suara buzzer ----------
let audio = null;
const voices = new Map();
function tone(id, freq) {
  if (!audio) return;
  let v = voices.get(id);
  if (!v) {
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = 'square';
    gain.gain.value = 0;
    osc.connect(gain).connect(audio.destination);
    osc.start();
    v = { osc, gain };
    voices.set(id, v);
  }
  const now = audio.currentTime;
  if (freq) v.osc.frequency.setTargetAtTime(freq, now, 0.005);
  v.gain.gain.setTargetAtTime(freq && !$('#bisu').checked ? 0.06 : 0, now, 0.01);
}
function silence() { for (const v of voices.values()) v.gain.gain.value = 0; }

// ---------- Kompilasi dan simulasi ----------
let runner = null;
let sim = null;
let raf = 0;
let compiling = false;

// Kompilasi di server. Mengembalikan hasil (hex) atau null kalau gagal.
async function compile() {
  const out = $('#keluaran');
  out.textContent = 'Mengompilasi…';
  out.className = 'keluaran';
  let data;
  try {
    const r = await fetch(BASE + 'api/compile', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF': CSRF },
      body: JSON.stringify({ code: cm.getValue() }),
    });
    data = await r.json();
    if (data.relogin) { location.href = BASE; return null; }
  } catch (e) {
    data = { ok: false, output: 'Server tidak bisa dihubungi. Periksa koneksi lalu coba lagi.' };
  }
  if (!data.ok) {
    out.textContent = data.output || 'Kompilasi gagal.';
    out.className = 'keluaran galat';
    markErrors(out.textContent);
    if (labEl.classList.contains('tanpa-kode')) setKode(true);
    return null;
  }
  clearErrorMarks();
  out.textContent = (data.output || 'Berhasil dikompilasi.') + (data.cached ? '\n(hasil kompilasi sebelumnya dipakai ulang)' : '');
  out.className = 'keluaran ok';
  return data;
}

// Verify: kompilasi saja.
async function verify() {
  if (compiling) return;
  compiling = true;
  setRunning(sim ? true : 'kompilasi');
  const data = await compile();
  compiling = false;
  setRunning(!!sim);
  if (data) $('#keluaran').textContent = 'Kode benar, siap dijalankan.\n' + $('#keluaran').textContent;
}

// Upload & Run: kompilasi lalu jalankan.
async function run() {
  if (compiling) return;
  stop();
  compiling = true;
  setRunning('kompilasi');
  if (!audio) { try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { audio = null; } }
  audio?.resume?.();
  const data = await compile();
  compiling = false;
  if (!data) { setRunning(false); return; }
  serialOut.textContent = '';
  serialBuf = '';
  runner = new AVRRunner(data.hex);
  runner.usart.onByteTransmit = (b) => serialAppend(String.fromCharCode(b));
  sim = new Simulation(project.circuit, runner, { tone });
  sim.invalidate();
  editor.running = true;
  setRunning(true);
  let last = performance.now();
  let simMs = 0;
  let realMs = 0;
  let speedAt = last;
  const frame = (now) => {
    const real = now - last;
    const dt = Math.min(250, real);
    last = now;
    const t0 = performance.now();
    let cycles = Math.round((dt / 1000) * FREQ);
    // Jangan sampai halaman macet: batasi waktu kerja per frame (lebih longgar kalau frame jarang).
    const budget = Math.max(28, Math.min(120, dt * 0.75));
    const chunk = 160000;
    while (cycles > 0 && performance.now() - t0 < budget) {
      const c = Math.min(chunk, cycles);
      runner.run(c);
      cycles -= c;
      simMs += (c / FREQ) * 1000;
    }
    realMs += real;
    runner.pumpRx();
    const stats = runner.collect();
    sim.solve(stats);
    editor.updateVisuals(sim.rt);
    if (now - speedAt > 1000) {
      const pct = realMs ? Math.round((simMs / realMs) * 100) : 100;
      $('#kecepatan').textContent = `Waktu simulasi ${(runner.cpu.cycles / FREQ).toFixed(1)} dtk · kecepatan ${Math.min(100, pct)}%`;
      $('#peringatan').textContent = [...sim.warnings].join(' ');
      simMs = 0; realMs = 0; speedAt = now;
    }
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
}

function stop() {
  cancelAnimationFrame(raf);
  raf = 0;
  runner = null;
  sim = null;
  editor.running = false;
  silence();
  editor.updateVisuals({});
  $('#peringatan').textContent = '';
  setRunning(false);
}

function setRunning(state) {
  const jalan = $('#jalankan');
  const berjalan = state === true;
  jalan.disabled = state === 'kompilasi';
  jalan.classList.toggle('berhenti', berjalan);
  jalan.querySelector('span').textContent = berjalan ? 'Stop' : state === 'kompilasi' ? 'Kompilasi…' : 'Run';
  $('#unggah').disabled = state === 'kompilasi';
  $('#periksa').disabled = state === 'kompilasi';
  $('#kecepatan').textContent = berjalan ? 'Berjalan…' : '';
  document.body.classList.toggle('berjalan', berjalan);
}

$('#jalankan').addEventListener('click', () => (sim ? stop() : run()));
$('#unggah').addEventListener('click', run);
$('#periksa').addEventListener('click', verify);

// ---------- Contoh (jendela kartu), menu File ----------
const INFO_CONTOH = {
  blink: ['Dasar', 'LED di pin 13 menyala dan mati bergantian setiap 1 detik.'],
  'tombol-led': ['Masukan', 'Tekan tombol (INPUT_PULLUP) untuk menyalakan LED.'],
  'potensio-pwm': ['Masukan', 'Putar potensiometer (A0) untuk mengatur terang LED lewat PWM.'],
  servo: ['Aktuator', 'Servo bergerak dari 0° ke 180° lalu kembali.'],
  ultrasonik: ['Sensor', 'HC-SR04 mengukur jarak lalu menampilkannya di Serial.'],
  buzzer: ['Keluaran', 'Buzzer pasif memainkan nada dengan tone().'],
  ldr: ['Sensor', 'Nilai cahaya modul LDR dibaca A0 dan dikirim ke Serial.'],
  'breadboard-led': ['Dasar', 'LED dan resistor dirakit di breadboard.'],
  'led-rgb': ['Keluaran', 'LED RGB berganti merah, hijau, dan biru.'],
  'seven-segment': ['Tampilan', 'Seven segment menghitung 0 sampai 9.'],
  'lcd-i2c': ['Tampilan', 'LCD 16×2 I2C menampilkan teks dan hitungan detik.'],
  dht: ['Sensor', 'Membaca suhu dan kelembapan DHT11 lalu mengirimnya ke Serial.'],
};
const dlgContoh = $('#dialog-contoh');
function unduhBerkas(nama, blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nama;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const namaBerkas = () => (project.nama || (TUGAS ? document.title.split(' – ')[0] : '') || 'proyek').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'proyek';
if (dlgContoh) {
  const kisi = $('#kisi-contoh');
  let n = 0;
  // Admin bisa menyembunyikan contoh dari siswa (halaman Pengaturan). Admin tetap melihat semua, dengan tanda.
  EXAMPLES.forEach((e, i) => {
    const tersembunyi = CONTOH.sembunyi.includes(e.id);
    if (tersembunyi && !CONTOH.admin) return;
    n++;
    const [grup, ket] = INFO_CONTOH[e.id] || ['Contoh', ''];
    const k = document.createElement('div');
    k.className = 'kartu-contoh';
    k.innerHTML = `<div class="kc-atas"><b></b><span class="tag"></span></div><p></p>
      <div class="kc-aksi"><button type="button" class="tombol utama kecil" data-muat>Muat ke kanvas</button><button type="button" class="tombol biasa kecil" data-unduh>Unduh .json</button></div>`;
    k.querySelector('b').textContent = `${n}. ${e.nama}`;
    k.querySelector('.tag').textContent = grup;
    k.querySelector('p').textContent = ket + (tersembunyi ? ' (Disembunyikan dari siswa.)' : '');
    k.querySelector('[data-muat]').addEventListener('click', () => {
      if (!confirm('Ganti proyek sekarang dengan contoh "' + e.nama + '"? Proyek yang sedang dibuka akan diganti.')) return;
      dlgContoh.close();
      openProject(cloneExample(i));
    });
    k.querySelector('[data-unduh]').addEventListener('click', () => {
      const c = cloneExample(i);
      unduhBerkas(e.id + '.arduino.json', new Blob([JSON.stringify(c, null, 1)], { type: 'application/json' }));
    });
    kisi.appendChild(k);
  });
  $('#judul-contoh').textContent = `Contoh rangkaian (${n})`;
  if (!n) $('#tombol-contoh').hidden = true;
  $('#tombol-contoh').addEventListener('click', () => dlgContoh.showModal());
  dlgContoh.querySelector('[data-tutup-dialog]').addEventListener('click', () => dlgContoh.close());
  dlgContoh.addEventListener('click', (e) => { if (e.target === dlgContoh) dlgContoh.close(); });
}

const menuFile = $('#menu-file');
function tutupMenuFile() {
  if (!menuFile || menuFile.hidden) return;
  menuFile.hidden = true;
  $('#tombol-file').setAttribute('aria-expanded', 'false');
}
if (menuFile) {
  $('#tombol-file').addEventListener('click', () => {
    menuFile.hidden = !menuFile.hidden;
    $('#tombol-file').setAttribute('aria-expanded', String(!menuFile.hidden));
    if (!menuFile.hidden) menuFile.querySelector('.menu-item').focus();
  });
  menuFile.addEventListener('click', (e) => { if (e.target.closest('.menu-item')) tutupMenuFile(); });
  menuFile.addEventListener('keydown', (e) => {
    const items = [...menuFile.querySelectorAll('.menu-item')];
    const i = items.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); tutupMenuFile(); $('#tombol-file').focus(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
  });
}
$('#baru')?.addEventListener('click', () => {
  if (!confirm('Buat proyek baru yang kosong? Proyek yang sedang dibuka akan diganti.')) return;
  openProject(blankProject());
});
$('#unduh')?.addEventListener('click', () => {
  project.code = cm.getValue();
  const { savedAt, ...isi } = project;
  unduhBerkas(namaBerkas() + '.arduino.json', new Blob([JSON.stringify(isi, null, 1)], { type: 'application/json' }));
});
$('#unduh-ino')?.addEventListener('click', () => {
  unduhBerkas(namaBerkas() + '.ino', new Blob([cm.getValue()], { type: 'text/plain' }));
});
$('#unduh-png')?.addEventListener('click', async () => {
  let data = '';
  try { data = await circuitPNG(); } catch (e) { data = ''; }
  if (!data) { toast('Gambar rangkaian tidak bisa dibuat.'); return; }
  const bin = atob(data);
  const buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  unduhBerkas(namaBerkas() + '.png', new Blob([buf], { type: 'image/png' }));
});
$('#buka')?.addEventListener('click', () => $('#berkas').click());
$('#berkas')?.addEventListener('change', async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  const p = parseProject(await f.text());
  if (p) openProject(p); else toast('Berkas ini bukan proyek Lab Arduino.');
});

function openProject(p) {
  stop();
  project = p;
  cm.setValue(p.code);
  if ($('#nama-proyek')) $('#nama-proyek').value = p.nama || '';
  editor.setCircuit(p.circuit);
  renderProps(null);
  $('#keluaran').textContent = '';
  $('#keluaran').className = 'keluaran';
  serialOut.textContent = '';
  resetHistory();
  updatePinInfo();
  save();
}

// ---------- Tugas: simpan draf dan kumpulkan ke LMS ----------
// Gaya yang dibutuhkan gambar rangkaian (SVG berdiri sendiri, tanpa lab.css).
const EXPORT_CSS = `.titik{fill:#D5D1C6}.pl{font:600 7px system-ui,sans-serif;fill:#e6f2f2}.hdr{fill:#1b1d20}
.pin{fill:#2b2f33;stroke:#d0a84c;stroke-width:1.4}.sel-box,.wire-hit,.wire-handle{display:none}
.wire-line{fill:none;stroke-width:3;stroke-linejoin:round;stroke-linecap:round}.glow{filter:blur(5px)}
.bb-hole{fill:#3b3f44;stroke:none}`;

async function circuitPNG() {
  const svg = $('#kanvas');
  let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
  for (const l of svg.querySelectorAll('.layer-parts, .layer-wires')) {
    const b = l.getBBox();
    if (!b.width && !b.height) continue;
    x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.width); y1 = Math.max(y1, b.y + b.height);
  }
  if (!isFinite(x0)) return '';
  const pad = 20;
  x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
  const w = x1 - x0; const h = y1 - y0;
  const scale = Math.max(0.5, Math.min(2, 2000 / w, 2000 / h));
  const clone = svg.cloneNode(true);
  clone.querySelector('.layer-temp')?.remove();
  clone.setAttribute('viewBox', `${x0} ${y0} ${w} ${h}`);
  clone.setAttribute('width', Math.round(w * scale));
  clone.setAttribute('height', Math.round(h * scale));
  clone.removeAttribute('class');
  const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  style.textContent = EXPORT_CSS;
  clone.insertBefore(style, clone.firstChild);
  const bg = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  for (const [k, v] of Object.entries({ x: x0, y: y0, width: w, height: h, fill: '#FBFAF7' })) bg.setAttribute(k, v);
  clone.insertBefore(bg, style.nextSibling);
  const xml = new XMLSerializer().serializeToString(clone);
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml);
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  const data = canvas.toDataURL('image/png').split(',')[1] || '';
  return data.length > 4e6 ? '' : data; // terlalu besar: kirim tanpa gambar
}

let sending = false;
async function kirim(submit, accept = false) {
  if (sending) return;
  project.code = cm.getValue();
  if (!project.code.trim()) { toast('Kode masih kosong.'); return; }
  sending = true;
  const tombol = [$('#simpan-draf'), $('#kumpulkan')].filter(Boolean);
  tombol.forEach((b) => { b.disabled = true; });
  $('#status-simpan').textContent = submit ? 'Mengumpulkan…' : 'Mengirim draf ke LMS…';
  let image = '';
  try { image = await circuitPNG(); } catch (e) { image = ''; }
  const { savedAt, ...isi } = project;
  let data;
  try {
    const r = await fetch(`${BASE}api/tugas/${TUGAS.cmid}/simpan`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF': CSRF },
      body: JSON.stringify({ code: project.code, project: isi, image, submit, acceptstatement: accept }),
    });
    data = await r.json();
  } catch (e) {
    data = { ok: false, message: 'LMS tidak bisa dihubungi. Draf tetap tersimpan di browser ini; coba lagi.' };
  }
  sending = false;
  tombol.forEach((b) => { b.disabled = false; });
  if (data.relogin) { location.href = BASE; return; }
  if (!data.ok) {
    $('#status-simpan').textContent = 'Belum terkirim';
    toast(data.message || 'Gagal mengirim ke LMS.');
    return;
  }
  project.savedAt = Date.now();
  try { localStorage.setItem(STORE, JSON.stringify(project)); } catch (e) { /* abaikan */ }
  if (submit || data.status === 'submitted') {
    try { localStorage.removeItem(STORE); } catch (e) { /* abaikan */ }
    toast('Tugas sudah dikumpulkan.');
    setTimeout(() => location.reload(), 900);
    return;
  }
  $('#status-simpan').textContent = 'Draf tersimpan di LMS ' + (data.waktu || '');
  toast('Draf tersimpan di LMS.');
}

if (TUGAS && TUGAS.canedit) {
  $('#simpan-draf')?.addEventListener('click', () => kirim(false));
  const dlg = $('#dialog-kumpul');
  $('#kumpulkan').addEventListener('click', () => {
    if ($('#setuju')) $('#setuju').checked = false;
    dlg.returnValue = '';
    dlg.showModal();
  });
  dlg.addEventListener('close', () => {
    if (dlg.returnValue !== 'kumpul') return;
    if ($('#setuju') && !$('#setuju').checked) { toast('Centang pernyataan dulu sebelum mengumpulkan.'); return; }
    kirim(true, !!$('#setuju')?.checked);
  });
}

let toastTimer = 0;
function toast(t) {
  const el = $('#toast');
  el.textContent = t;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 3500);
}

// Untuk uji otomatis dari konsol.
window.lab = {
  run, stop, editor, cm, formatOhm,
  open: (i) => openProject(cloneExample(i)),
  png: circuitPNG,
  get sim() { return sim; }, get runner() { return runner; }, get project() { return project; },
  serial: () => serialOut.textContent + serialBuf,
  // Uji: jalankan simulasi `sec` detik secara langsung (frame 20 ms), tanpa menunggu animasi browser.
  step(sec) {
    if (!runner) return;
    cancelAnimationFrame(raf);
    const per = Math.round(0.02 * FREQ);
    for (let i = 0; i < Math.round(sec / 0.02); i++) {
      runner.run(per);
      runner.pumpRx();
      sim.solve(runner.collect());
    }
    editor.updateVisuals(sim.rt);
  },
};
