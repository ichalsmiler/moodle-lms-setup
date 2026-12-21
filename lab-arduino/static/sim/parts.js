// Definisi komponen: ukuran, pin (koordinat lokal), gambar SVG, dan properti yang bisa diubah.
// Gambar dibuat sendiri (sederhana), bukan salinan gambar dari aplikasi lain.

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------- Arduino Uno ----------
const UNO_TOP = [
  ['AREF', 96], ['GND.1', 106], ['D13', 116], ['D12', 126], ['D11', 136], ['D10', 146], ['D9', 156], ['D8', 166],
  ['D7', 184], ['D6', 194], ['D5', 204], ['D4', 214], ['D3', 224], ['D2', 234], ['D1', 244], ['D0', 254],
];
const UNO_BOTTOM = [
  ['IOREF', 104], ['RESET', 114], ['3V3', 124], ['5V', 134], ['GND.2', 144], ['GND.3', 154], ['VIN', 164],
  ['A0', 184], ['A1', 194], ['A2', 204], ['A3', 214], ['A4', 224], ['A5', 234],
];
const PWM = new Set(['D3', 'D5', 'D6', 'D9', 'D10', 'D11']);

function unoPinLabel(id) {
  if (id.startsWith('GND')) return 'GND';
  if (/^D\d+$/.test(id)) {
    const n = id.slice(1);
    const extra = n === '0' ? ' (RX)' : n === '1' ? ' (TX)' : PWM.has(id) ? ' (PWM ~)' : n === '13' ? ' (LED L)' : '';
    return 'Pin ' + n + extra;
  }
  if (id === 'A4') return 'Pin analog A4 (SDA)';
  if (id === 'A5') return 'Pin analog A5 (SCL)';
  if (/^A\d$/.test(id)) return 'Pin analog ' + id;
  return id;
}

const uno = {
  title: 'Arduino Uno',
  w: 280, h: 210,
  pins: [
    ...UNO_TOP.map(([id, x]) => ({ id, x, y: 12, label: unoPinLabel(id) })),
    ...UNO_BOTTOM.map(([id, x]) => ({ id, x, y: 198, label: unoPinLabel(id) })),
  ],
  svg() {
    const topLabels = UNO_TOP.map(([id, x]) => {
      const t = id.startsWith('GND') ? 'GND' : id.replace(/^D/, '');
      const tilde = PWM.has(id) ? '~' : '';
      return `<text x="${x + 2.4}" y="21" class="pl" text-anchor="end" transform="rotate(-90 ${x + 2.4} 21)">${tilde}${t}</text>`;
    }).join('');
    const botLabels = UNO_BOTTOM.map(([id, x]) => {
      const t = id.startsWith('GND') ? 'GND' : id;
      return `<text x="${x + 2.4}" y="186" class="pl" transform="rotate(-90 ${x + 2.4} 186)">${t}</text>`;
    }).join('');
    const holes = [...UNO_TOP.map(([, x]) => [x, 12]), ...UNO_BOTTOM.map(([, x]) => [x, 198])]
      .map(([x, y]) => `<rect x="${x - 2}" y="${y - 2}" width="4" height="4" fill="#3b3f44"/>`).join('');
    const headers = `<rect x="91" y="6" width="80" height="12" class="hdr"/><rect x="179" y="6" width="80" height="12" class="hdr"/>
      <rect x="99" y="192" width="70" height="12" class="hdr"/><rect x="179" y="192" width="60" height="12" class="hdr"/>${holes}`;
    const chipPins = Array.from({ length: 14 }, (_, i) => `<rect x="${124 + i * 10}" y="109" width="4" height="5" fill="#c3c7cc"/><rect x="${124 + i * 10}" y="144" width="4" height="5" fill="#c3c7cc"/>`).join('');
    const hole = (x, y) => `<circle cx="${x}" cy="${y}" r="5.5" fill="#fff"/><circle cx="${x}" cy="${y}" r="3.6" fill="#f2f4f6" stroke="#c9ced3" stroke-width=".8"/>`;
    const cap = (x) => `<circle cx="${x}" cy="174" r="11" fill="#3a3e43"/><circle cx="${x}" cy="172" r="9.6" fill="#e4e6e8"/><path d="M${x - 9} 175 A9.6 9.6 0 0 0 ${x + 9} 175" fill="#c4c8cc"/>`;
    const ui = 'font-family:system-ui,sans-serif;font-weight:700';
    return `
      <path d="M8 0 H256 L264 8 V58 L276 70 V176 L264 188 V202 Q264 210 256 210 H8 Q0 210 0 202 V8 Q0 0 8 0 Z" fill="#2f6ea3" stroke="#245a87" stroke-width="2"/>
      ${hole(62, 13)}${hole(268, 80)}${hole(268, 172)}${hole(88, 199)}
      <rect x="12" y="7" width="20" height="20" rx="3" fill="#e9eaec" stroke="#b6bbc0"/><circle cx="22" cy="17" r="6" fill="#b4432f"/>
      <rect x="-14" y="44" width="56" height="50" rx="2" fill="#d6d8db" stroke="#9ea3a8"/>
      <rect x="-14" y="50" width="50" height="38" fill="#e8e9eb"/><line x1="34" y1="50" x2="34" y2="88" stroke="#b5b9bd"/>
      <rect x="-8" y="156" width="48" height="40" rx="4" fill="#2a2c2f"/><rect x="-8" y="162" width="40" height="28" rx="2" fill="#1c1d1f"/>
      <rect x="72" y="66" width="18" height="18" rx="1.5" fill="#2b2d30"/>
      <rect x="104" y="47" width="10" height="5" rx="1" class="led-l" fill="#d8d4cc"/>
      <rect x="104" y="62" width="10" height="5" rx="1" fill="#d8dadd"/><rect x="104" y="71" width="10" height="5" rx="1" fill="#d8dadd"/>
      <text x="100" y="52" class="pl" text-anchor="end">L</text>
      <text x="100" y="67" class="pl" text-anchor="end">TX</text><text x="100" y="76" class="pl" text-anchor="end">RX</text>
      <g fill="none" stroke="#fff" stroke-width="3.4">
        <ellipse cx="155" cy="62" rx="10" ry="7.5"/><ellipse cx="175" cy="62" rx="10" ry="7.5"/>
        <path d="M150.5 62 H159.5 M170.5 62 H179.5 M175 57.5 V66.5" stroke-width="2.2"/>
      </g>
      <text x="165" y="85" text-anchor="middle" style="${ui};font-size:10.5px;letter-spacing:.6px;fill:#fff">ARDUINO</text>
      <rect x="190" y="56" width="54" height="24" rx="12" fill="none" stroke="#fff" stroke-width="1.1" stroke-dasharray="1.6 1.2"/>
      <text x="217" y="74" text-anchor="middle" style="${ui};font-size:15px;fill:none;stroke:#fff;stroke-width:.8">UNO</text>
      <rect x="234" y="88" width="10" height="5" rx="1" fill="#d8dadd"/><text x="247" y="93" class="pl">ON</text>
      <rect x="50" y="98" width="50" height="14" rx="7" fill="#d9dbde" stroke="#a6abb0"/>
      <text x="75" y="107.5" text-anchor="middle" style="font:600 6px system-ui,sans-serif;fill:#9ba1a7">16.000</text>
      <rect x="20" y="126" width="16" height="22" rx="1" fill="#2b2d30"/><rect x="36" y="129" width="5" height="16" fill="#9ea3a8"/>
      <rect x="14" y="134" width="6" height="7" fill="#c3c7cc"/>
      <rect x="76" y="126" width="12" height="12" rx="1" fill="#2b2d30"/>
      <rect x="86" y="146" width="8" height="11" rx="1" fill="#2b2d30"/>
      ${cap(58)}${cap(83)}
      <rect x="118" y="114" width="146" height="30" rx="2" fill="#2b2d30"/>${chipPins}
      <circle cx="131" cy="129" r="3.4" fill="#17181a"/><circle cx="251" cy="129" r="3.4" fill="#17181a"/>
      <text x="219" y="49" text-anchor="middle" class="pl" style="font-size:7.5px">DIGITAL (PWM~)</text>
      <line x1="179" y1="40" x2="259" y2="40" stroke="#e6f2f2" stroke-width=".8"/>
      <text x="134" y="156" text-anchor="middle" class="pl" style="font-size:7.5px">POWER</text>
      <text x="209" y="156" text-anchor="middle" class="pl" style="font-size:7.5px">ANALOG IN</text>
      <line x1="99" y1="159" x2="169" y2="159" stroke="#e6f2f2" stroke-width=".8"/><line x1="179" y1="159" x2="239" y2="159" stroke="#e6f2f2" stroke-width=".8"/>
      ${headers}${topLabels}${botLabels}`;
  },
  update(el, rt) {
    const l = el.querySelector('.led-l');
    if (l) l.setAttribute('fill', mix('#d8d4cc', '#ffb02e', rt.l || 0));
  },
};

// Lencana polaritas (+ merah, − gelap) yang selalu terbaca di latar terang.
function polar(x, y, plus) {
  return `<g class="polar"><circle cx="${x}" cy="${y}" r="4.6" fill="${plus ? '#d62828' : '#2b2f33'}" stroke="#fff" stroke-width="1"/>`
    + `<text x="${x}" y="${y + 2.6}" text-anchor="middle" style="font:700 8px system-ui,sans-serif;fill:#fff">${plus ? '+' : '−'}</text></g>`;
}

// Label pin berwarna: p = daya (merah), g = GND (hitam), s = sinyal (teal).
const TAG_FILL = { p: '#d62828', g: '#1b1e21', s: '#0e7c66' };
function tag(x, y, t, kind) {
  const w = t.length * 3.5 + 3.5;
  return `<rect x="${x - w / 2}" y="${y - 4}" width="${w}" height="8" rx="2" fill="${TAG_FILL[kind]}" stroke="#fff" stroke-width=".6"/>`
    + `<text x="${x}" y="${y + 2.1}" text-anchor="middle" style="font:700 5.8px system-ui,sans-serif;fill:#fff">${t}</text>`;
}

// ---------- LED ----------
const LED_COLORS = { merah: '#ff2d2d', hijau: '#22e05a', kuning: '#ffd31a', biru: '#2e8bff', putih: '#ffffff', oranye: '#ff8a1a' };
const LED_OFF = { merah: '#8c2b2b', hijau: '#2b6e3c', kuning: '#8c7a2b', biru: '#2b4c8c', putih: '#b8bcc2', oranye: '#8c552b' };

const led = {
  title: 'LED',
  w: 24, h: 52,
  pins: [
    { id: 'A', x: 7, y: 50, label: 'Anoda (+, kaki panjang)' },
    { id: 'K', x: 17, y: 50, label: 'Katoda (−, kaki pendek)' },
  ],
  defaults: { warna: 'merah' },
  props: [{ key: 'warna', label: 'Warna', type: 'select', options: Object.keys(LED_COLORS) }],
  svg(p) {
    const off = LED_OFF[p.warna] || LED_OFF.merah;
    return `
      <path d="M7 26 V50" stroke="#d62828" stroke-width="2" fill="none"/>
      <path d="M17 26 V50" stroke="#9aa0a6" stroke-width="2" fill="none"/>
      <circle class="glow" cx="12" cy="13" r="16" fill="${LED_COLORS[p.warna] || '#f22'}" opacity="0"/>
      <path class="dome" d="M2 26 V13 A10 10 0 0 1 22 13 V26 Z" fill="${off}" stroke="rgba(0,0,0,.35)"/>
      <path d="M0 25 Q0 24 1 24 H21 V28 H1 Q0 28 0 27 Z" fill="${off}" stroke="rgba(0,0,0,.35)"/>
      ${polar(7, 38, true)}${polar(17, 38, false)}`;
  },
  update(el, rt, p) {
    const b = rt.bright || 0;
    el.querySelector('.dome').setAttribute('fill', mix(LED_OFF[p.warna] || '#8c2b2b', LED_COLORS[p.warna] || '#f22', Math.min(1, b * 1.2)));
    el.querySelector('.glow').setAttribute('opacity', (b * 0.45).toFixed(2));
  },
};

// ---------- Resistor ----------
const BAND = ['#000000', '#8b4513', '#e01b1b', '#ff7f00', '#ffd700', '#18a218', '#1f4fff', '#8a2be2', '#808080', '#ffffff'];
function bands(ohm) {
  ohm = Math.max(1, Math.round(ohm));
  let exp = 0;
  let v = ohm;
  while (v >= 100) { v = Math.round(v / 10); exp++; }
  if (v < 10) { v *= 10; exp--; }
  const mult = exp < 0 ? '#c9a227' : BAND[exp];
  return [BAND[Math.floor(v / 10)], BAND[v % 10], mult];
}
export function formatOhm(o) {
  if (o >= 1e6) return +(o / 1e6).toFixed(2) + ' MΩ';
  if (o >= 1e3) return +(o / 1e3).toFixed(2) + ' kΩ';
  return o + ' Ω';
}

const resistor = {
  title: 'Resistor',
  w: 60, h: 16,
  pins: [{ id: '1', x: 0, y: 8, label: 'Kaki 1' }, { id: '2', x: 60, y: 8, label: 'Kaki 2' }],
  defaults: { ohm: 220 },
  props: [{ key: 'ohm', label: 'Hambatan (Ω)', type: 'select', options: [100, 220, 330, 470, 1000, 4700, 10000], format: formatOhm }],
  svg(p) {
    const [a, b, c] = bands(+p.ohm || 220);
    return `
      <path d="M0 8 H16 M44 8 H60" stroke="#9aa0a6" stroke-width="2"/>
      <rect x="14" y="2" width="32" height="12" rx="5" fill="#e3c99a" stroke="#b09466"/>
      <rect x="19" y="2" width="3" height="12" fill="${a}"/><rect x="25" y="2" width="3" height="12" fill="${b}"/>
      <rect x="31" y="2" width="3" height="12" fill="${c}"/><rect x="39" y="2" width="3" height="12" fill="#c9a227"/>`;
  },
  title2: (p) => formatOhm(+p.ohm),
};

// ---------- Tombol ----------
const button = {
  title: 'Tombol tekan',
  w: 40, h: 40,
  pins: [{ id: '1', x: 0, y: 20, label: 'Kaki 1' }, { id: '2', x: 40, y: 20, label: 'Kaki 2' }],
  defaults: { warna: '#d33' },
  props: [{ key: 'warna', label: 'Warna tutup', type: 'select', options: ['#d33', '#2a6fdb', '#1d9b4c', '#e6b800', '#222'] , format: (c) => ({ '#d33': 'merah', '#2a6fdb': 'biru', '#1d9b4c': 'hijau', '#e6b800': 'kuning', '#222': 'hitam' }[c]) }],
  interactive: true,
  svg(p) {
    return `
      <path d="M0 20 H6 M34 20 H40" stroke="#9aa0a6" stroke-width="2"/>
      <rect x="4" y="4" width="32" height="32" rx="3" fill="#2b2f33"/>
      <circle cx="8" cy="8" r="1.8" fill="#666"/><circle cx="32" cy="8" r="1.8" fill="#666"/>
      <circle cx="8" cy="32" r="1.8" fill="#666"/><circle cx="32" cy="32" r="1.8" fill="#666"/>
      <circle class="cap" cx="20" cy="20" r="10" fill="${p.warna}" stroke="rgba(0,0,0,.4)" stroke-width="2"/>`;
  },
  update(el, rt) {
    el.querySelector('.cap').setAttribute('r', rt.pressed ? 8.5 : 10);
  },
};

// ---------- Potensiometer ----------
const pot = {
  title: 'Potensiometer',
  w: 50, h: 58,
  pins: [
    { id: '1', x: 5, y: 56, label: 'Kaki 1 (ke GND)' },
    { id: 'W', x: 25, y: 56, label: 'Wiper (keluaran, ke pin analog)' },
    { id: '2', x: 45, y: 56, label: 'Kaki 2 (ke 5V)' },
  ],
  defaults: { nilai: 50 },
  props: [{ key: 'nilai', label: 'Putaran (%)', type: 'range', min: 0, max: 100, live: true }],
  wheel: 'nilai',
  svg() {
    return `
      <path d="M5 40 V56 M25 40 V56 M45 40 V56" stroke="#9aa0a6" stroke-width="2"/>
      <rect x="0" y="6" width="50" height="38" rx="4" fill="#1d4f91"/>
      <circle cx="25" cy="24" r="15" fill="#d6d9dc" stroke="#9aa0a6"/>
      <line class="knob" x1="25" y1="24" x2="25" y2="11" stroke="#333" stroke-width="3" stroke-linecap="round"/>
      ${tag(6, 47, 'GND', 'g')}${tag(25, 47, 'OUT', 's')}${tag(44, 47, '5V', 'p')}`;
  },
  update(el, rt, p) {
    const a = -135 + 270 * ((+p.nilai || 0) / 100);
    el.querySelector('.knob').setAttribute('transform', `rotate(${a} 25 24)`);
  },
};

// ---------- Modul sensor cahaya (LDR) ----------
const ldr = {
  title: 'Sensor cahaya (LDR)',
  w: 60, h: 50,
  pins: [
    { id: 'VCC', x: 15, y: 48, label: 'VCC (5V)' },
    { id: 'GND', x: 30, y: 48, label: 'GND' },
    { id: 'AO', x: 45, y: 48, label: 'AO (keluaran analog)' },
  ],
  defaults: { cahaya: 60 },
  props: [{ key: 'cahaya', label: 'Cahaya (%)', type: 'range', min: 0, max: 100, live: true }],
  wheel: 'cahaya',
  svg() {
    return `
      <path d="M15 36 V48 M30 36 V48 M45 36 V48" stroke="#9aa0a6" stroke-width="2"/>
      <rect x="0" y="0" width="60" height="38" rx="3" fill="#1d3f70"/>
      <circle cx="30" cy="16" r="10" fill="#f1e4c3" stroke="#b9a77c"/>
      <path d="M23 12 h4 v4 h4 v-4 h4 M23 20 h4 v-4 M31 20 h4" stroke="#b5462f" stroke-width="1.5" fill="none"/>
      <text x="4" y="9" style="font:700 6px system-ui,sans-serif;fill:#cfe0f5">LDR</text>
      ${tag(15, 33, 'VCC', 'p')}${tag(30, 33, 'GND', 'g')}${tag(45, 33, 'AO', 's')}
      <circle class="sun" cx="52" cy="8" r="5" fill="#ffd31a" opacity=".6"/>`;
  },
  update(el, rt, p) { el.querySelector('.sun').setAttribute('opacity', (0.1 + (+p.cahaya || 0) / 110).toFixed(2)); },
};

// ---------- Buzzer pasif ----------
const buzzer = {
  title: 'Buzzer',
  w: 40, h: 50,
  pins: [{ id: '+', x: 15, y: 48, label: 'Buzzer + (ke pin)' }, { id: '-', x: 25, y: 48, label: 'Buzzer − (ke GND)' }],
  svg() {
    return `
      <path d="M15 34 V48 M25 34 V48" stroke="#9aa0a6" stroke-width="2"/>
      <circle cx="20" cy="18" r="17" fill="#1f2226"/><circle cx="20" cy="18" r="4" fill="#3a3f45"/>
      ${polar(15, 41, true)}${polar(25, 41, false)}
      <g class="waves" opacity="0" stroke="#e85d04" stroke-width="2" fill="none">
        <path d="M40 8 q6 10 0 20"/><path d="M45 4 q9 14 0 28"/></g>`;
  },
  update(el, rt) { el.querySelector('.waves').setAttribute('opacity', rt.freq ? 1 : 0); },
};

// ---------- Motor servo ----------
const servo = {
  title: 'Motor servo',
  w: 100, h: 44,
  pins: [
    { id: 'GND', x: 0, y: 12, label: 'GND (coklat)' },
    { id: 'V+', x: 0, y: 22, label: 'V+ 5V (merah)' },
    { id: 'SIG', x: 0, y: 32, label: 'Sinyal PWM (oranye)' },
  ],
  svg() {
    return `
      <path d="M0 12 H14" stroke="#6b3e1d" stroke-width="3"/><path d="M0 22 H14" stroke="#d22" stroke-width="3"/>
      <path d="M0 32 H14" stroke="#f08c00" stroke-width="3"/>
      <rect x="14" y="4" width="84" height="36" rx="4" fill="#2160b8"/>
      <rect x="8" y="0" width="96" height="6" rx="2" fill="#1b4f99" opacity=".7"/>
      <text x="34" y="37" style="font:700 6px system-ui,sans-serif;fill:#cfe0f5">SERVO</text>
      ${tag(24, 12, 'GND', 'g')}${tag(24, 22, '5V', 'p')}${tag(24, 32, 'SIG', 's')}
      <circle cx="72" cy="22" r="10" fill="#e9eaec"/>
      <g class="horn"><path d="M72 22 L72 -14" stroke="#f4f5f6" stroke-width="9" stroke-linecap="round"/>
      <circle cx="72" cy="22" r="6" fill="#fff" stroke="#bbb"/></g>`;
  },
  update(el, rt) {
    const a = rt.angle ?? 90;
    el.querySelector('.horn').setAttribute('transform', `rotate(${a - 90} 72 22)`);
  },
};

// ---------- Sensor ultrasonik (HC-SR04) ----------
const ultrasonic = {
  title: 'Sensor jarak ultrasonik',
  w: 100, h: 56,
  pins: [
    { id: 'VCC', x: 23, y: 54, label: 'VCC (5V)' },
    { id: 'TRIG', x: 41, y: 54, label: 'TRIG (pin keluaran)' },
    { id: 'ECHO', x: 59, y: 54, label: 'ECHO (pin masukan)' },
    { id: 'GND', x: 77, y: 54, label: 'GND' },
  ],
  defaults: { jarak: 100 },
  props: [{ key: 'jarak', label: 'Jarak benda (cm)', type: 'range', min: 2, max: 400, live: true }],
  wheel: 'jarak',
  svg() {
    return `
      <path d="M23 42 V54 M41 42 V54 M59 42 V54 M77 42 V54" stroke="#9aa0a6" stroke-width="2"/>
      <rect x="0" y="0" width="100" height="44" rx="3" fill="#1f5fa8"/>
      <circle cx="22" cy="18" r="14" fill="#c4c8cc" stroke="#8d949b" stroke-width="2"/><circle cx="22" cy="18" r="9" fill="#3a3f45"/>
      <circle cx="78" cy="18" r="14" fill="#c4c8cc" stroke="#8d949b" stroke-width="2"/><circle cx="78" cy="18" r="9" fill="#3a3f45"/>
      ${tag(23, 38, 'VCC', 'p')}${tag(41, 38, 'TRIG', 's')}${tag(59, 38, 'ECHO', 's')}${tag(77, 38, 'GND', 'g')}`;
  },
};


// ---------- LED RGB (4 kaki) ----------
const rgb = {
  title: 'LED RGB',
  w: 40, h: 56,
  pins: [
    { id: 'R', x: 5, y: 54, label: 'R (merah)' },
    { id: 'COM', x: 15, y: 54, label: 'Kaki bersama (kaki terpanjang)' },
    { id: 'G', x: 25, y: 54, label: 'G (hijau)' },
    { id: 'B', x: 35, y: 54, label: 'B (biru)' },
  ],
  defaults: { jenis: 'katoda' },
  props: [{ key: 'jenis', label: 'Jenis', type: 'select', options: ['katoda', 'anoda'],
    format: (o) => (o === 'katoda' ? 'Katoda bersama (COM ke GND)' : 'Anoda bersama (COM ke 5V)') }],
  svg(p) {
    const com = p.jenis === 'anoda' ? tag(15, 44, '+', 'p') : tag(15, 44, '−', 'g');
    return `
      <path d="M5 28 V54" stroke="#d62828" stroke-width="2"/><path d="M15 28 V54" stroke="#9aa0a6" stroke-width="2"/>
      <path d="M25 28 V54" stroke="#1d9b4c" stroke-width="2"/><path d="M35 28 V54" stroke="#2a6fdb" stroke-width="2"/>
      <circle class="glow" cx="20" cy="14" r="18" fill="#fff" opacity="0"/>
      <path class="dome" d="M6 28 V14 A14 14 0 0 1 34 14 V28 Z" fill="#d8dadd" stroke="rgba(0,0,0,.3)"/>
      <rect x="3" y="27" width="34" height="4" rx="1" fill="#d8dadd" stroke="rgba(0,0,0,.3)"/>
      ${tag(5, 44, 'R', 's')}${com}${tag(25, 44, 'G', 's')}${tag(35, 44, 'B', 's')}`;
  },
  update(el, rt) {
    const r = Math.min(1, (rt.r || 0) * 1.2);
    const g = Math.min(1, (rt.g || 0) * 1.2);
    const b = Math.min(1, (rt.b || 0) * 1.2);
    const on = Math.max(r, g, b);
    const hex = (v) => Math.round(v * 255).toString(16).padStart(2, '0');
    const col = on ? '#' + hex(r / on) + hex(g / on) + hex(b / on) : '#ffffff';
    el.querySelector('.dome').setAttribute('fill', mix('#d8dadd', col, on));
    const glow = el.querySelector('.glow');
    glow.setAttribute('fill', col);
    glow.setAttribute('opacity', (on * 0.5).toFixed(2));
  },
};

// ---------- Seven segment 1 digit ----------
// Pin atas: G F COM A B, bawah: E D COM C DP (seperti modul 5161). Jarak baris pin 80: di breadboard misalnya baris c dan i.
const SEG_TOP = ['G', 'F', 'COM.1', 'A', 'B'];
const SEG_BOT = ['E', 'D', 'COM.2', 'C', 'DP'];
export const SEGMENTS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'DP'];
// Bentuk segmen: heksagon rapi di kotak angka (kiri 17, kanan 39, atas 20, tengah 40, bawah 60), tebal 4.
const SEG_BOX = { L: 17, R: 39, T: 20, M: 40, B: 60, t: 4, g: 1.2 };
function segH(yc) {
  const { L, R, t, g } = SEG_BOX;
  return `M${L + g} ${yc} L${L + g + t / 2} ${yc - t / 2} L${R - g - t / 2} ${yc - t / 2} L${R - g} ${yc} L${R - g - t / 2} ${yc + t / 2} L${L + g + t / 2} ${yc + t / 2} Z`;
}
function segV(xc, y1, y2) {
  const { t, g } = SEG_BOX;
  return `M${xc} ${y1 + g} L${xc + t / 2} ${y1 + g + t / 2} L${xc + t / 2} ${y2 - g - t / 2} L${xc} ${y2 - g} L${xc - t / 2} ${y2 - g - t / 2} L${xc - t / 2} ${y1 + g + t / 2} Z`;
}
const SEG_SHAPE = (() => {
  const { L, R, T, M, B } = SEG_BOX;
  return { A: segH(T), B: segV(R, T, M), C: segV(R, M, B), D: segH(B), E: segV(L, M, B), F: segV(L, T, M), G: segH(M) };
})();
const seg7 = {
  title: 'Seven segment',
  w: 60, h: 80,
  pins: [
    ...SEG_TOP.map((id, i) => ({ id, x: 10 + i * 10, y: 0, label: id.startsWith('COM') ? 'COM (kaki bersama)' : 'Segmen ' + id })),
    ...SEG_BOT.map((id, i) => ({ id, x: 10 + i * 10, y: 60 + 20, label: id.startsWith('COM') ? 'COM (kaki bersama)' : id === 'DP' ? 'Titik (DP)' : 'Segmen ' + id })),
  ],
  defaults: { jenis: 'katoda', warna: 'merah' },
  props: [
    { key: 'jenis', label: 'Jenis', type: 'select', options: ['katoda', 'anoda'],
      format: (o) => (o === 'katoda' ? 'Katoda bersama (COM ke GND)' : 'Anoda bersama (COM ke 5V)') },
    { key: 'warna', label: 'Warna', type: 'select', options: ['merah', 'hijau', 'biru', 'kuning'] },
  ],
  svg(p) {
    const com = p.jenis === 'anoda' ? '+' : '−';
    const segs = Object.entries(SEG_SHAPE).map(([k, d]) => `<path class="seg" data-seg="${k}" d="${d}" fill="#3a2a2a"/>`).join('');
    // Label di dalam badan, tepat di bawah pin atas / di atas pin bawah (tidak tertutup lingkaran pin).
    const lbl = (arr, y) => arr.map((id, i) => `<text x="${10 + i * 10}" y="${y}" text-anchor="middle" style="font:700 5.5px system-ui,sans-serif;fill:#c9ced4">${id.startsWith('COM') ? com : id}</text>`).join('');
    return `
      <rect x="2" y="2" width="56" height="76" rx="4" fill="#1d1f22" stroke="#000"/>
      <rect x="8" y="14" width="44" height="52" rx="2" fill="#141517"/>
      ${segs}<circle class="seg" data-seg="DP" cx="${SEG_BOX.R + 6}" cy="${SEG_BOX.B}" r="2.4" fill="#3a2a2a"/>
      ${lbl(SEG_TOP, 11.5)}${lbl(SEG_BOT, 73)}`;
  },
  update(el, rt, p) {
    const on = SEG_COL[p.warna] || SEG_COL.merah;
    el.querySelectorAll('.seg').forEach((s) => {
      const v = (rt.seg && rt.seg[s.dataset.seg]) || 0;
      s.setAttribute('fill', mix('#3a2a2a', on, Math.min(1, v * 1.2)));
    });
  },
};
const SEG_COL = { merah: '#ff3b2f', hijau: '#2ee86a', biru: '#3c9bff', kuning: '#ffd21f' };

// ---------- LCD 16x2 dengan modul I2C (PCF8574) ----------
const LCD_CHAR = { 0x5c: '¥', 0x7e: '→', 0x7f: '←', 0xdf: '°', 0xff: '█', 0xa5: '·' };
const lcd = {
  title: 'LCD 16x2 (I2C)',
  w: 230, h: 80,
  pins: [
    { id: 'GND', x: 0, y: 25, label: 'GND' },
    { id: 'VCC', x: 0, y: 35, label: 'VCC (5V)' },
    { id: 'SDA', x: 0, y: 45, label: 'SDA (ke A4)' },
    { id: 'SCL', x: 0, y: 55, label: 'SCL (ke A5)' },
  ],
  defaults: { alamat: '0x27' },
  props: [{ key: 'alamat', label: 'Alamat I2C', type: 'select', options: ['0x27', '0x3F'] }],
  svg() {
    let cells = '';
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 16; c++) {
        const x = 30 + c * 11.5; const y = 25 + r * 18;
        cells += `<rect x="${x}" y="${y}" width="10" height="15" rx=".5" class="lcd-cell" fill="rgba(255,255,255,.08)"/>`;
      }
    }
    let texts = '';
    for (let r = 0; r < 2; r++) texts += `<text class="lcd-row" data-r="${r}" x="30" y="${37 + r * 18}" style="white-space:pre;font:600 14px 'JetBrains Mono',Consolas,monospace;fill:#0d2a10" textLength="182" lengthAdjust="spacing"></text>`;
    return `
      <rect x="6" y="0" width="224" height="80" rx="4" fill="#1d6e33" stroke="#0f4a20"/>
      <rect x="20" y="14" width="202" height="52" rx="3" fill="#1a1a1a"/>
      <rect class="lcd-bg" x="24" y="18" width="194" height="44" rx="2" fill="#5f7a2a"/>
      ${cells}${texts}<g class="lcd-cg"></g><g class="lcd-cur"></g>
      <rect x="0" y="18" width="14" height="44" rx="2" fill="#16181b"/>
      ${tag(19, 25, 'GND', 'g')}${tag(19, 35, 'VCC', 'p')}${tag(19, 45, 'SDA', 's')}${tag(19, 55, 'SCL', 's')}
      <text x="120" y="10" text-anchor="middle" style="font:600 6px system-ui,sans-serif;fill:#cfe8d5">LCD 1602 · I2C</text>`;
  },
  update(el, rt) {
    const d = rt.lcd;
    const ver = d ? d.version + (d.backlight ? 1e9 : 0) + (d.display ? 2e9 : 0) : -1;
    if (el._ver === ver) return;
    el._ver = ver;
    const lit = d && d.backlight;
    el.querySelector('.lcd-bg').setAttribute('fill', lit ? '#9ccc3d' : '#5f7a2a');
    const cg = el.querySelector('.lcd-cg');
    const cur = el.querySelector('.lcd-cur');
    let pix = '';
    el.querySelectorAll('.lcd-row').forEach((t) => {
      const r = +t.dataset.r;
      let line = '';
      for (let c = 0; c < 16; c++) {
        const code = d && d.display ? d.charAt(r, c) : 0x20;
        if (code < 16) {
          line += ' ';
          const rows = d.cgram.subarray((code & 7) * 8, (code & 7) * 8 + 8);
          for (let yy = 0; yy < 8; yy++) for (let xx = 0; xx < 5; xx++) {
            if (rows[yy] & (16 >> xx)) pix += `M${30 + c * 11.5 + xx * 2} ${25 + r * 18 + yy * 1.875}h1.8v1.7h-1.8z`;
          }
        } else if (code >= 0x20 && code < 0x7e && code !== 0x5c) line += String.fromCharCode(code);
        else line += LCD_CHAR[code] || ' ';
      }
      t.textContent = line;
    });
    cg.innerHTML = pix ? `<path d="${pix}" fill="#0d2a10"/>` : '';
    cur.innerHTML = '';
    if (d && d.display && (d.cursor || d.blink)) {
      const pos = d.cursorPos();
      if (pos) {
        const x = 30 + pos[1] * 11.5; const y = 25 + pos[0] * 18;
        cur.innerHTML = d.blink ? `<rect x="${x}" y="${y}" width="10" height="15" fill="#0d2a10" opacity=".55"/>`
          : `<rect x="${x}" y="${y + 13.5}" width="10" height="1.5" fill="#0d2a10"/>`;
      }
    }
  },
};

// ---------- Sensor suhu & kelembapan DHT11 / DHT22 (modul 3 pin) ----------
const dht = {
  title: 'Sensor suhu DHT',
  w: 40, h: 62,
  pins: [
    { id: 'VCC', x: 10, y: 60, label: 'VCC (+, 5V)' },
    { id: 'DATA', x: 20, y: 60, label: 'DATA / OUT (ke pin digital)' },
    { id: 'GND', x: 30, y: 60, label: 'GND (−)' },
  ],
  defaults: { tipe: 'DHT11', suhu: 28, lembap: 60 },
  props: [
    { key: 'tipe', label: 'Tipe', type: 'select', options: ['DHT11', 'DHT22'] },
    { key: 'suhu', label: 'Suhu (°C)', type: 'range', min: -20, max: 60, live: true },
    { key: 'lembap', label: 'Kelembapan (%)', type: 'range', min: 0, max: 100, live: true },
  ],
  wheel: 'suhu',
  svg(p) {
    const body = p.tipe === 'DHT22' ? '#f2f2ee' : '#3d8fd6';
    const grill = Array.from({ length: 4 }, (_, i) => `<rect x="9" y="${10 + i * 7}" width="22" height="3" rx="1" fill="rgba(0,0,0,.25)"/>`).join('');
    return `
      <path d="M10 46 V60 M20 46 V60 M30 46 V60" stroke="#9aa0a6" stroke-width="2"/>
      <rect x="2" y="0" width="36" height="46" rx="3" fill="${body}" stroke="rgba(0,0,0,.3)"/>${grill}
      <text x="20" y="43" text-anchor="middle" style="font:700 6px system-ui,sans-serif;fill:${p.tipe === 'DHT22' ? '#333' : '#fff'}">${p.tipe}</text>
      ${tag(10, 52, '+', 'p')}${tag(20, 52, 'S', 's')}${tag(30, 52, '−', 'g')}`;
  },
  title2: (p) => `${p.suhu}°C ${p.lembap}%`,
};

// ---------- Breadboard (setengah) ----------
// Lubang berjarak 10 satuan. Kolom 1-30; baris a-e terhubung per kolom, f-j terhubung per kolom;
// rel atas/bawah (− dan +) terhubung sepanjang papan. Kaki komponen yang tepat di atas lubang otomatis tersambung.
const BB_COLS = 30;
const BB_X = (c) => 20 + (c - 1) * 10;
const BB_ROWS = { a: 40, b: 50, c: 60, d: 70, e: 80, f: 110, g: 120, h: 130, i: 140, j: 150 };
const BB_RAILS = { tn: [10, 'Rel − atas'], tp: [20, 'Rel + atas'], bp: [170, 'Rel + bawah'], bn: [180, 'Rel − bawah'] };
const bbPins = [];
for (const [r, [y, lbl]] of Object.entries(BB_RAILS)) {
  for (let c = 1; c <= BB_COLS; c++) if ((c - 1) % 6 !== 5) bbPins.push({ id: r + c, x: BB_X(c), y, label: lbl });
}
for (const [r, y] of Object.entries(BB_ROWS)) {
  for (let c = 1; c <= BB_COLS; c++) bbPins.push({ id: r + c, x: BB_X(c), y, label: `Baris ${r} kolom ${c}` });
}
// Kelompok lubang yang terhubung di dalam breadboard: kunci kelompok untuk tiap id pin.
export function boardGroup(pinId) {
  const m = /^([a-j]|tn|tp|bp|bn)(\d+)$/.exec(pinId);
  if (!m) return null;
  if (m[1].length === 2) return m[1];
  return ('abcde'.includes(m[1]) ? 'atas' : 'bawah') + m[2];
}
const breadboard = {
  title: 'Breadboard',
  w: 330, h: 190,
  board: true,
  pins: bbPins,
  svg() {
    let lbl = '';
    for (let c = 1; c <= BB_COLS; c++) {
      if (c === 1 || c % 5 === 0) {
        lbl += `<text x="${BB_X(c)}" y="33" text-anchor="middle" style="font:500 5px system-ui,sans-serif;fill:#8a8f96">${c}</text>`;
        lbl += `<text x="${BB_X(c)}" y="162" text-anchor="middle" style="font:500 5px system-ui,sans-serif;fill:#8a8f96">${c}</text>`;
      }
    }
    for (const [r, y] of Object.entries(BB_ROWS)) {
      lbl += `<text x="9" y="${y + 2}" text-anchor="middle" style="font:500 5px system-ui,sans-serif;fill:#8a8f96">${r}</text>`;
      lbl += `<text x="321" y="${y + 2}" text-anchor="middle" style="font:500 5px system-ui,sans-serif;fill:#8a8f96">${r}</text>`;
    }
    const rail = (y, col) => `<path d="M14 ${y} H316" stroke="${col}" stroke-width="1"/>`;
    return `
      <rect x="0" y="0" width="330" height="190" rx="6" fill="#f1efe8" stroke="#d3cfc4"/>
      <rect x="4" y="91" width="322" height="8" rx="2" fill="#e2ded3"/>
      ${rail(4, '#2a6fdb')}${rail(26, '#d62828')}${rail(164, '#d62828')}${rail(186, '#2a6fdb')}
      <text x="8" y="12" style="font:700 7px system-ui,sans-serif;fill:#2a6fdb">−</text>
      <text x="8" y="23" style="font:700 7px system-ui,sans-serif;fill:#d62828">+</text>
      <text x="8" y="173" style="font:700 7px system-ui,sans-serif;fill:#d62828">+</text>
      <text x="8" y="183" style="font:700 7px system-ui,sans-serif;fill:#2a6fdb">−</text>
      ${lbl}`;
  },
};

// ---------- Catatan teks (tanpa pin, tidak ikut simulasi; sejak 2026-12-21) ----------
function wrapText(t, max, lines) {
  const out = [];
  for (const para of String(t || '').split(/\n/)) {
    let line = '';
    for (const w of para.split(/\s+/).filter(Boolean)) {
      const word = w.length > max ? w.slice(0, max) : w;
      if (line && (line + ' ' + word).length > max) { out.push(line); line = word; } else line = line ? line + ' ' + word : word;
    }
    out.push(line);
  }
  if (out.length > lines) { out.length = lines; out[lines - 1] = out[lines - 1].slice(0, max - 1) + '…'; }
  return out;
}
const catatan = {
  title: 'Catatan',
  w: 170, h: 74,
  pins: [],
  defaults: { teks: 'Tulis catatan di sini' },
  props: [{ key: 'teks', label: 'Isi catatan', type: 'text', max: 140 }],
  svg(p) {
    const baris = wrapText(p.teks, 30, 5).map((l, i) => `<text x="10" y="${18 + i * 12}" style="font:500 9.5px system-ui,sans-serif;fill:#4a3b00">${esc(l)}</text>`).join('');
    return `<rect x="0" y="0" width="170" height="74" rx="4" fill="#fff4b8" stroke="#e0c95a"/>
      <path d="M150 74 L170 54 V70 a4 4 0 0 1 -4 4z" fill="#f0dc7a"/>${baris}`;
  },
};

export const PARTS = { uno, breadboard, catatan, led, rgb, resistor, button, pot, ldr, buzzer, servo, ultrasonic, seg7, lcd, dht };
export const PALETTE = ['uno', 'breadboard', 'led', 'rgb', 'resistor', 'button', 'pot', 'ldr', 'buzzer', 'servo',
  'ultrasonic', 'seg7', 'lcd', 'dht'];

export function partSVG(part) {
  const def = PARTS[part.type];
  const pins = def.board
    ? def.pins.map((pin) => `<rect class="pin bb-hole" data-pin="${esc(pin.id)}" x="${pin.x - 2}" y="${pin.y - 2}" width="4" height="4" rx=".8"><title>${esc(pin.label)}</title></rect>`).join('')
    : def.pins.map((pin) =>
      `<circle class="pin" data-pin="${esc(pin.id)}" cx="${pin.x}" cy="${pin.y}" r="4"><title>${esc(pin.label)}</title></circle>`).join('');
  return `<g class="body">${def.svg(part.props)}</g>${pins}`;
}

export function pinPos(part, pinId) {
  const def = PARTS[part.type];
  const pin = def.pins.find((p) => p.id === pinId);
  if (!pin) return null;
  const [x, y] = rotate(pin.x, pin.y, def.w / 2, def.h / 2, part.rot || 0);
  return [part.x + x, part.y + y];
}

export function pinLabel(part, pinId) {
  const pin = PARTS[part.type].pins.find((p) => p.id === pinId);
  return pin ? pin.label : pinId;
}

function rotate(x, y, cx, cy, deg) {
  const r = (deg * Math.PI) / 180;
  const c = Math.round(Math.cos(r));
  const s = Math.round(Math.sin(r));
  const dx = x - cx;
  const dy = y - cy;
  return [cx + dx * c - dy * s, cy + dx * s + dy * c];
}

function mix(a, b, t) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (sh) => Math.round(((pa >> sh) & 255) * (1 - t) + ((pb >> sh) & 255) * t);
  return '#' + ((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1);
}
