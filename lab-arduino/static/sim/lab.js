// Halaman Lab Arduino: editor kode, kanvas rangkaian, kompilasi, simulasi, Serial Monitor.
import { AVRRunner, FREQ } from './avr.js?v=12';
import { Simulation } from './sim.js?v=12';
import { CircuitEditor } from './editor.js?v=12';
import { PARTS, PALETTE, formatOhm } from './parts.js?v=12';
import { EXAMPLES, cloneExample } from './examples.js?v=12';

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

// Satu menu "Tambah komponen", dikelompokkan supaya bilah tidak penuh tombol.
const palette = $('#palet');
const paletBtn = $('#tambah-komponen');
const PALET_GRUP = [
  ['Papan', ['uno', 'breadboard']],
  ['Keluaran', ['led', 'rgb', 'buzzer', 'servo', 'seg7', 'lcd']],
  ['Masukan dan sensor', ['button', 'pot', 'ldr', 'ultrasonic', 'dht']],
  ['Lainnya', ['resistor']],
];
const sudah = new Set(PALET_GRUP.flatMap(([, t]) => t));
const sisa = PALETTE.filter((t) => !sudah.has(t));
if (sisa.length) PALET_GRUP[PALET_GRUP.length - 1][1].push(...sisa);
for (const [judul, types] of PALET_GRUP) {
  const grup = document.createElement('div');
  grup.className = 'menu-grup';
  grup.setAttribute('role', 'group');
  grup.setAttribute('aria-label', judul);
  const h = document.createElement('div');
  h.className = 'menu-judul';
  h.textContent = judul;
  grup.appendChild(h);
  palette.appendChild(grup);
  for (const type of types) {
    if (!PARTS[type]) continue;
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'menuitem');
    b.className = 'menu-item';
    b.textContent = PARTS[type].title;
    b.addEventListener('click', () => {
      tutupPalet(true);
      if (type === 'uno' && project.circuit.parts.some((p) => p.type === 'uno')) {
        toast('Rangkaian sudah punya Arduino Uno. Simulasi hanya menjalankan satu Uno.');
        return;
      }
      editor.addPart(type);
    });
    grup.appendChild(b);
  }
}
function bukaPalet() {
  palette.hidden = false;
  paletBtn.setAttribute('aria-expanded', 'true');
  palette.querySelector('.menu-item')?.focus();
}
function tutupPalet(fokus) {
  if (palette.hidden) return;
  palette.hidden = true;
  paletBtn.setAttribute('aria-expanded', 'false');
  if (fokus) paletBtn.focus();
}
paletBtn.addEventListener('click', () => (palette.hidden ? bukaPalet() : tutupPalet(false)));
document.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('.menu-komponen')) tutupPalet(false);
});
palette.addEventListener('keydown', (e) => {
  const items = [...palette.querySelectorAll('.menu-item')];
  const i = items.indexOf(document.activeElement);
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); tutupPalet(true); }
  else if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
  else if (e.key === 'Tab') tutupPalet(false);
});

function renderProps(sel) {
  const box = $('#properti');
  box.innerHTML = '';
  if (!sel) { box.hidden = true; return; }
  box.hidden = false;
  if (sel.kind === 'wire') {
    const w = project.circuit.wires.find((x) => x.id === sel.id);
    box.innerHTML = `<h3>Kabel</h3><div class="baris-warna">${['#222222', '#d62828', '#1d9b4c', '#2a6fdb', '#e67700', '#e6b800', '#7048e8', '#ffffff']
      .map((c) => `<button type="button" class="warna${c === w.color ? ' aktif' : ''}" data-c="${c}" style="background:${c}" aria-label="Warna ${c}"></button>`).join('')}</div>
      <div class="aksi"><button type="button" class="tombol biasa kecil" id="hapus">Hapus kabel</button></div>`;
    box.querySelectorAll('.warna').forEach((b) => b.addEventListener('click', () => { editor.setWireColor(w.id, b.dataset.c); renderProps(sel); }));
    box.querySelector('#hapus').addEventListener('click', () => editor.removeSelected());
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
    }
  }
  if (p.type === 'button') html += '<p class="kecil">Saat simulasi berjalan, klik dan tahan tombol untuk menekannya.</p>';
  if (def.wheel) html += '<p class="kecil">Bisa juga: arahkan mouse ke komponen lalu putar roda mouse.</p>';
  html += '<div class="aksi"><button type="button" class="tombol biasa kecil" id="putar">Putar (R)</button><button type="button" class="tombol biasa kecil" id="hapus">Hapus (Del)</button></div>';
  box.innerHTML = html;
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

// ---------- Lipat panel kode / komponen ----------
// Satu panel bisa diperkecil supaya panel lain memenuhi layar. Pilihan diingat di browser.
// Kalau panel komponen dilipat, Serial Monitor pindah ke bawah kode supaya tetap terlihat.
const labEl = $('main.lab');
const LIPAT = 'lab-arduino:lipat';
const serialEl = $('.serial');
function setLipat(mode) {
  labEl.classList.toggle('kode-kecil', mode === 'kode');
  labEl.classList.toggle('rangkaian-kecil', mode === 'rangkaian');
  const tujuan = mode === 'rangkaian' ? $('.panel-kode') : $('.panel-rangkaian');
  if (serialEl.parentElement !== tujuan) {
    tujuan.appendChild(serialEl);
    const out = $('#serial-keluaran');
    out.scrollTop = out.scrollHeight;
  }
  try { localStorage.setItem(LIPAT, mode); } catch (e) { /* abaikan */ }
  requestAnimationFrame(() => { cm.refresh(); editor.applyView(); });
}
$('#lipat-kode').addEventListener('click', () => setLipat('kode'));
$('#lipat-rangkaian').addEventListener('click', () => { tutupPalet(false); setLipat('rangkaian'); });
document.querySelectorAll('.lipatan').forEach((b) => b.addEventListener('click', () => setLipat('')));
setLipat((() => { try { return localStorage.getItem(LIPAT) || ''; } catch (e) { return ''; } })());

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
      const atBottom = serialOut.scrollTop + serialOut.clientHeight >= serialOut.scrollHeight - 20;
      serialOut.textContent = (serialOut.textContent + serialBuf).slice(-20000);
      serialBuf = '';
      if (atBottom) serialOut.scrollTop = serialOut.scrollHeight;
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

async function run() {
  stop();
  const out = $('#keluaran');
  out.textContent = 'Mengompilasi…';
  out.className = 'keluaran';
  setRunning('kompilasi');
  if (!audio) { try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { audio = null; } }
  audio?.resume?.();
  let data;
  try {
    const r = await fetch(BASE + 'api/compile', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF': CSRF },
      body: JSON.stringify({ code: cm.getValue() }),
    });
    data = await r.json();
    if (data.relogin) { location.href = BASE; return; }
  } catch (e) {
    data = { ok: false, output: 'Server tidak bisa dihubungi. Periksa koneksi lalu coba lagi.' };
  }
  if (!data.ok) {
    out.textContent = data.output || 'Kompilasi gagal.';
    out.className = 'keluaran galat';
    markErrors(out.textContent);
    setRunning(false);
    return;
  }
  clearErrorMarks();
  out.textContent = (data.output || 'Berhasil dikompilasi.') + (data.cached ? '\n(hasil kompilasi sebelumnya dipakai ulang)' : '');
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
  jalan.disabled = state === 'kompilasi';
  jalan.textContent = state === true ? '↻ Ulangi' : state === 'kompilasi' ? 'Mengompilasi…' : '▶ Jalankan';
  $('#hentikan').disabled = state !== true;
  $('#kecepatan').textContent = state === true ? 'Berjalan…' : state === 'kompilasi' ? '' : 'Simulasi berhenti';
  document.body.classList.toggle('berjalan', state === true);
}

$('#jalankan').addEventListener('click', run);
$('#hentikan').addEventListener('click', stop);

// ---------- Contoh, baru, unduh, buka ----------
const sel = $('#contoh');
// Admin bisa menyembunyikan contoh dari siswa (halaman Pengaturan). Admin tetap melihat semua, dengan tanda.
if (sel) EXAMPLES.forEach((e, i) => {
  const tersembunyi = CONTOH.sembunyi.includes(e.id);
  if (tersembunyi && !CONTOH.admin) return;
  const o = document.createElement('option');
  o.value = i;
  o.textContent = e.nama + (tersembunyi ? ' (disembunyikan dari siswa)' : '');
  sel.appendChild(o);
});
if (sel && sel.options.length <= 1) { sel.hidden = true; $('label[for=contoh]')?.remove(); }
sel?.addEventListener('change', () => {
  if (sel.value === '') return;
  if (confirm('Ganti proyek sekarang dengan contoh "' + EXAMPLES[sel.value].nama + '"? Proyek yang sedang dibuka akan diganti.')) {
    openProject(cloneExample(+sel.value));
  }
  sel.value = '';
});
$('#baru')?.addEventListener('click', () => {
  if (!confirm('Buat proyek baru yang kosong? Proyek yang sedang dibuka akan diganti.')) return;
  openProject(blankProject());
});
$('#mulai-ulang')?.addEventListener('click', () => {
  if (!confirm('Mulai ulang dari awal tugas? Rangkaian dan kode yang sedang dibuka akan diganti.')) return;
  openProject(starterProject());
});
$('#unduh')?.addEventListener('click', () => {
  project.code = cm.getValue();
  const blob = new Blob([JSON.stringify(project, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = (project.nama || (TUGAS ? document.title.split(' – ')[0] : '') || 'proyek').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') + '.arduino.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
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
  serialOut.textContent = '';
  save();
}

// ---------- Tugas: simpan draf dan kumpulkan ke LMS ----------
// Gaya yang dibutuhkan gambar rangkaian (SVG berdiri sendiri, tanpa lab.css).
const EXPORT_CSS = `.titik{fill:#D5D1C6}.pl{font:600 7px system-ui,sans-serif;fill:#e6f2f2}.hdr{fill:#1b1d20}
.pin{fill:#2b2f33;stroke:#d0a84c;stroke-width:1.4}.sel-box,.wire-hit{display:none}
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
