// Penyelesai rangkaian sederhana (logika + tegangan perkiraan) yang menghubungkan emulator dengan komponen.
//
// Model:
// - Kabel dan tombol yang ditekan menyatukan pin menjadi satu "net".
// - Sumber kuat: pin Arduino mode OUTPUT, 5V/3V3/VIN, GND, keluaran modul (potensio, LDR, ECHO).
// - Resistor meneruskan tegangan secara "lemah" ke net yang tidak punya sumber kuat (pull-up/pull-down).
// - Pull-up internal (INPUT_PULLUP) hanya berlaku kalau net tidak punya sumber lain.
// - LED menyala kalau anoda lebih tinggi dari katoda; kecerahan mengikuti duty cycle (PWM).
import { FREQ } from './avr.js?v=12';
import { PARTS, pinPos, boardGroup, SEGMENTS } from './parts.js?v=12';
import { LCD1602, dhtBytes, dhtSchedule } from './devices.js?v=12';

const UNO_RAIL = { '5V': 5, '3V3': 3.3, VIN: 5, IOREF: 5, 'GND.1': 0, 'GND.2': 0, 'GND.3': 0 };

function unoPinIndex(id) {
  if (/^D\d+$/.test(id)) return +id.slice(1);
  if (/^A\d$/.test(id)) return 14 + +id.slice(1);
  return -1;
}

class DSU {
  constructor() { this.p = new Map(); }
  find(a) {
    if (!this.p.has(a)) this.p.set(a, a);
    let r = a;
    while (this.p.get(r) !== r) r = this.p.get(r);
    while (this.p.get(a) !== r) { const n = this.p.get(a); this.p.set(a, r); a = n; }
    return r;
  }
  union(a, b) { const ra = this.find(a); const rb = this.find(b); if (ra !== rb) this.p.set(ra, rb); }
}

const key = (part, pin) => part + '.' + pin;

export class Simulation {
  constructor(circuit, runner, hooks = {}) {
    this.circuit = circuit;
    this.runner = runner;
    this.hooks = hooks;
    this.rt = {};          // keadaan komponen saat berjalan (tombol ditekan, sudut servo, ...)
    this.warnings = new Set();
    this.topo = null;
    for (const p of circuit.parts) this.rt[p.id] = {};
    runner.onPinChange = () => this.solve(null);
  }

  // Dipanggil saat kabel/komponen berubah atau tombol ditekan.
  invalidate() { this.topo = null; this.solve(null); }

  buildTopology() {
    const dsu = new DSU();
    const { parts, wires } = this.circuit;
    for (const w of wires) dsu.union(key(w.a.part, w.a.pin), key(w.b.part, w.b.pin));
    for (const p of parts) {
      if (p.type === 'uno') {
        dsu.union(key(p.id, 'GND.1'), key(p.id, 'GND.2'));
        dsu.union(key(p.id, 'GND.1'), key(p.id, 'GND.3'));
      }
      if (p.type === 'button' && this.rt[p.id]?.pressed) dsu.union(key(p.id, '1'), key(p.id, '2'));
      if (p.type === 'seg7') dsu.union(key(p.id, 'COM.1'), key(p.id, 'COM.2'));
    }
    // Breadboard: lubang dalam satu strip terhubung; kaki komponen yang tepat di atas lubang ikut tersambung.
    const holes = new Map();
    for (const b of parts) {
      if (!PARTS[b.type].board) continue;
      for (const pin of PARTS[b.type].pins) {
        dsu.union(key(b.id, pin.id), b.id + '#' + boardGroup(pin.id));
        const [x, y] = pinPos(b, pin.id);
        holes.set(Math.round(x) + ',' + Math.round(y), key(b.id, pin.id));
      }
    }
    if (holes.size) {
      for (const p of parts) {
        if (PARTS[p.type].board) continue;
        for (const pin of PARTS[p.type].pins) {
          const [x, y] = pinPos(p, pin.id);
          const h = holes.get(Math.round(x) + ',' + Math.round(y));
          if (h) dsu.union(key(p.id, pin.id), h);
        }
      }
    }
    this.topo = { dsu, uno: parts.find((p) => p.type === 'uno') };
    // Lebih dari satu Uno: hanya Uno pertama yang menjalankan program.
  }

  net(part, pin) { return this.topo.dsu.find(key(part, pin)); }

  // stats: hasil runner.collect() (per frame) atau null (perubahan sesaat).
  solve(stats) {
    if (!this.topo) this.buildTopology();
    const { parts } = this.circuit;
    const runner = this.runner;
    const uno = this.topo.uno;
    const nets = new Map(); // id net -> {v, duty, src, strong, hi, lo}
    const N = (id) => {
      let n = nets.get(id);
      if (!n) { n = { v: null, duty: 0, src: -1, strong: false, hi: false, lo: false, pull: false }; nets.set(id, n); }
      return n;
    };
    const drive = (id, v, duty, src = -1) => {
      const n = N(id);
      if (v > 0.5) n.hi = true; else n.lo = true;
      if (n.strong && n.v !== v) { n.short = true; }
      if (!n.strong || v < n.v) { n.v = v; n.duty = duty; n.src = src; }
      n.strong = true;
    };

    // 1) Sumber kuat digital: pin Arduino OUTPUT dan rel daya.
    if (uno) {
      for (const [pin, v] of Object.entries(UNO_RAIL)) drive(this.net(uno.id, pin), v, v > 0 ? 1 : 0);
      for (let i = 0; i < 20; i++) {
        const pin = i < 14 ? 'D' + i : 'A' + (i - 14);
        const id = this.net(uno.id, pin);
        if (runner && runner.isOutput(i)) {
          const lvl = runner.pins[i].level;
          drive(id, lvl ? 5 : 0, stats ? stats[i].duty : lvl, i);
        } else if (runner && runner.isPullUp(i)) {
          N(id).pull = true;
        }
      }
    }
    const volt = (part, pin) => { const n = nets.get(this.net(part, pin)); return n && n.strong ? n.v : null; };
    const powered = (p, vcc, gnd) => (volt(p.id, vcc) ?? 0) >= 4 && volt(p.id, gnd) === 0;

    // 2) Keluaran modul yang bergantung pada catu daya.
    for (const p of parts) {
      const rt = this.rt[p.id];
      if (p.type === 'pot') {
        const v1 = volt(p.id, '1');
        const v2 = volt(p.id, '2');
        if (v1 !== null && v2 !== null) {
          const v = v1 + (v2 - v1) * ((+p.props.nilai || 0) / 100);
          drive(this.net(p.id, 'W'), v, v / 5);
        }
      } else if (p.type === 'ldr') {
        if (powered(p, 'VCC', 'GND')) {
          const v = 5 * (1 - (+p.props.cahaya || 0) / 100); // modul LDR umum: makin terang, tegangan AO makin kecil
          drive(this.net(p.id, 'AO'), v, v / 5);
        }
      } else if (p.type === 'ultrasonic') {
        if (powered(p, 'VCC', 'GND')) drive(this.net(p.id, 'ECHO'), rt.echo ? 5 : 0, rt.echo ? 1 : 0);
      } else if (p.type === 'dht') {
        if (powered(p, 'VCC', 'GND')) {
          if (rt.driving) drive(this.net(p.id, 'DATA'), rt.out ? 5 : 0, rt.out ? 1 : 0);
          else N(this.net(p.id, 'DATA')).pull = true; // modul DHT punya resistor pull-up
        } else rt.driving = false;
      }
    }

    // I2C: LCD terhubung kalau SDA ke A4, SCL ke A5, dan mendapat daya.
    if (runner) {
      const devs = new Map();
      for (const p of parts) {
        if (p.type !== 'lcd') continue;
        const rt = this.rt[p.id];
        const ok = uno && powered(p, 'VCC', 'GND') && this.net(p.id, 'SDA') === this.net(uno.id, 'A4')
          && this.net(p.id, 'SCL') === this.net(uno.id, 'A5');
        if (!ok) { rt.lcd = null; continue; }
        rt.lcd ||= new LCD1602();
        devs.set(parseInt(p.props.alamat || '0x27', 16), rt.lcd);
      }
      runner.i2cDevice = (addr) => devs.get(addr) || null;
    }

    // 3) Resistor meneruskan tegangan ke net tanpa sumber kuat (beberapa putaran untuk rantai resistor).
    const res = parts.filter((p) => p.type === 'resistor').map((p) => [N(this.net(p.id, '1')), N(this.net(p.id, '2'))]);
    for (let round = 0; round < 6; round++) {
      let changed = false;
      for (const [a, b] of res) {
        if (a.v === null && b.v !== null) { a.v = b.v; a.duty = b.duty; a.src = b.src; changed = true; }
        else if (b.v === null && a.v !== null) { b.v = a.v; b.duty = a.duty; b.src = a.src; changed = true; }
      }
      if (!changed) break;
    }
    for (const n of nets.values()) if (n.v === null && n.pull) { n.v = 5; n.duty = 1; }

    // 4) Masukan ke Arduino.
    if (uno && runner) {
      for (let i = 0; i < 20; i++) {
        if (runner.isOutput(i)) continue;
        const pin = i < 14 ? 'D' + i : 'A' + (i - 14);
        const n = nets.get(this.net(uno.id, pin));
        const v = n && n.v !== null ? n.v : 0;
        runner.setInput(i, v >= 2.5);
        if (i >= 14) runner.setAnalog(i - 14, v);
      }
      for (let i = 14; i < 20; i++) {
        if (!runner.isOutput(i)) continue;
        runner.setAnalog(i - 14, runner.pins[i].level ? 5 : 0);
      }
    }

    // 5) Komponen yang bereaksi seketika (sensor ultrasonik membaca TRIG).
    for (const p of parts) {
      if (p.type !== 'ultrasonic' || !runner) continue;
      const rt = this.rt[p.id];
      const n = nets.get(this.net(p.id, 'TRIG'));
      const trig = !!(n && n.v !== null && n.v >= 2.5);
      if (rt.trig && !trig && !rt.busy && powered(p, 'VCC', 'GND')) {
        rt.busy = true;
        const cm = Math.max(2, Math.min(400, +p.props.jarak || 100));
        const cpu = runner.cpu;
        const start = 16 * 250;
        cpu.addClockEvent(() => { rt.echo = true; this.solve(null); }, start);
        cpu.addClockEvent(() => { rt.echo = false; rt.busy = false; this.solve(null); }, start + Math.round(cm * 58.3 * 16));
      }
      rt.trig = trig;
    }

    // 6) DHT: Arduino menarik DATA ke LOW (sinyal mulai) lalu melepasnya -> sensor membalas 40 bit data.
    for (const p of parts) {
      if (p.type !== 'dht' || !runner) continue;
      const rt = this.rt[p.id];
      const n = nets.get(this.net(p.id, 'DATA'));
      const unoLow = !!(n && n.strong && n.v === 0 && n.src >= 0) && !rt.driving;
      const now = runner.cpu.cycles;
      if (unoLow) { if (rt.lowAt == null) rt.lowAt = now; continue; }
      if (rt.lowAt == null) continue;
      const lama = now - rt.lowAt;
      rt.lowAt = null;
      if (lama < 16 * 500 || rt.busy || !powered(p, 'VCC', 'GND')) continue;
      rt.busy = true;
      const cpu = runner.cpu;
      for (const [us, level] of dhtSchedule(dhtBytes(p.props.tipe, +p.props.suhu, +p.props.lembap))) {
        cpu.addClockEvent(() => {
          rt.driving = level !== null;
          rt.out = level;
          if (level === null) rt.busy = false;
          this.solve(null);
        }, Math.round(us * 16));
      }
    }

    if (stats) this.frameVisuals(nets, stats);
    return nets;
  }

  frameVisuals(nets, stats) {
    const { parts } = this.circuit;
    const warn = new Set();
    const get = (p, pin) => nets.get(this.net(p.id, pin)) || { v: null, duty: 0, src: -1, strong: false };
    for (const n of nets.values()) if (n.short) warn.add('Korsleting: ada pin yang terhubung langsung ke 5V dan GND sekaligus.');
    for (const p of parts) {
      const rt = this.rt[p.id];
      if (p.type === 'uno') {
        rt.l = this.runner && this.runner.isOutput(13) ? stats[13].duty : 0;
      } else if (p.type === 'led') {
        const a = get(p, 'A');
        const k = get(p, 'K');
        if (a.v !== null && k.v !== null) {
          rt.bright = Math.max(0, a.duty - k.duty);
          if (rt.bright > 0 && a.strong && k.strong) warn.add('LED tanpa resistor: di dunia nyata LED atau pin Arduino bisa rusak. Pasang resistor 220 Ω.');
        } else rt.bright = 0;
      } else if (p.type === 'rgb') {
        const com = get(p, 'COM');
        const anoda = p.props.jenis === 'anoda';
        for (const ch of ['R', 'G', 'B']) {
          const x = get(p, ch);
          let b = 0;
          if (x.v !== null && com.v !== null) {
            b = Math.max(0, anoda ? com.duty - x.duty : x.duty - com.duty);
            if (b > 0 && x.strong && com.strong) warn.add('LED RGB tanpa resistor: pasang resistor 220 Ω di kaki R, G, dan B.');
          }
          rt[ch.toLowerCase()] = b;
        }
      } else if (p.type === 'seg7') {
        const com = get(p, 'COM.1');
        const anoda = p.props.jenis === 'anoda';
        rt.seg = {};
        for (const sg of SEGMENTS) {
          const x = get(p, sg);
          rt.seg[sg] = x.v !== null && com.v !== null ? Math.max(0, anoda ? com.duty - x.duty : x.duty - com.duty) : 0;
        }
      } else if (p.type === 'buzzer') {
        const a = get(p, '+');
        const k = get(p, '-');
        let f = 0;
        if (a.src >= 0 && k.v === 0) f = stats[a.src].freq;
        rt.freq = f > 30 && f < 15000 ? f : 0;
        this.hooks.tone?.(p.id, rt.freq);
      } else if (p.type === 'servo') {
        const sig = get(p, 'SIG');
        const ok = (get(p, 'V+').v ?? 0) >= 4 && get(p, 'GND').v === 0;
        if (ok && sig.src >= 0 && stats[sig.src].pulseUs > 400) {
          const us = stats[sig.src].pulseUs;
          const target = Math.max(0, Math.min(180, ((us - 544) / (2400 - 544)) * 180));
          const cur = rt.angle ?? 90;
          const step = 8; // servo tidak berpindah seketika
          rt.angle = Math.abs(target - cur) <= step ? target : cur + Math.sign(target - cur) * step;
        }
      }
    }
    this.warnings = warn;
  }
}

export { FREQ };
