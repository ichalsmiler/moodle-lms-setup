// Perangkat yang punya "otak" sendiri: LCD 16x2 HD44780 lewat modul I2C PCF8574, dan sensor DHT11/DHT22.

// ---------- LCD HD44780 + PCF8574 ----------
// Bit PCF8574 pada modul umum: P0=RS, P1=RW, P2=EN, P3=lampu latar, P4-P7=D4-D7.
export class LCD1602 {
  constructor() {
    this.ddram = new Uint8Array(128).fill(0x20);
    this.cgram = new Uint8Array(64);
    this.ac = 0;
    this.cg = false;
    this.mode8 = true;
    this.pending = null;
    this.display = false;
    this.cursor = false;
    this.blink = false;
    this.incr = true;
    this.shiftOnWrite = false;
    this.shift = 0;
    this.backlight = false;
    this.port = 0;
    this.version = 0;
  }

  // Satu byte dari Arduino ke PCF8574 = keadaan 8 pin keluarannya.
  write(byte) {
    const prev = this.port;
    this.port = byte;
    const bl = !!(byte & 8);
    if (bl !== this.backlight) { this.backlight = bl; this.version++; }
    if ((prev & 4) && !(byte & 4)) this.latch(byte); // data dibaca LCD saat EN turun
    return true;
  }

  read() { return this.port; }

  latch(port) {
    if (port & 2) return; // RW=1 (baca status sibuk): diabaikan
    const rs = port & 1;
    const nib = port >> 4;
    if (this.mode8) { this.exec(rs, nib << 4); return; }
    if (this.pending === null) { this.pending = nib; return; }
    const v = (this.pending << 4) | nib;
    this.pending = null;
    this.exec(rs, v);
  }

  step(addr, dir) {
    // Mode 2 baris: alamat 0x00-0x27 lalu 0x40-0x67.
    let a = addr + dir;
    if (dir > 0) { if (a === 0x28) a = 0x40; else if (a === 0x68) a = 0x00; }
    else { if (a === 0x3f) a = 0x27; else if (a < 0) a = 0x67; }
    return a;
  }

  exec(rs, v) {
    const dir = this.incr ? 1 : -1;
    if (rs) {
      if (this.cg) { this.cgram[this.ac & 63] = v & 31; this.ac = (this.ac + dir) & 63; }
      else {
        this.ddram[this.ac & 127] = v;
        this.ac = this.step(this.ac, dir);
        if (this.shiftOnWrite) this.shift += dir;
      }
      this.version++;
      return;
    }
    if (v & 0x80) { this.ac = v & 0x7f; this.cg = false; this.version++; return; }
    if (v & 0x40) { this.ac = v & 0x3f; this.cg = true; return; }
    if (v & 0x20) { this.mode8 = !!(v & 0x10); this.pending = null; return; }
    if (v & 0x10) {
      const right = !!(v & 4);
      if (v & 8) this.shift += right ? -1 : 1; // geser tampilan
      else this.ac = this.step(this.ac, right ? 1 : -1); // geser kursor
      this.version++;
      return;
    }
    if (v & 8) { this.display = !!(v & 4); this.cursor = !!(v & 2); this.blink = !!(v & 1); this.version++; return; }
    if (v & 4) { this.incr = !!(v & 2); this.shiftOnWrite = !!(v & 1); return; }
    if (v & 2) { this.ac = 0; this.shift = 0; this.cg = false; this.version++; return; }
    if (v & 1) { this.ddram.fill(0x20); this.ac = 0; this.shift = 0; this.incr = true; this.cg = false; this.version++; }
  }

  addrAt(r, c) { return (r ? 0x40 : 0) + ((((c + this.shift) % 40) + 40) % 40); }

  charAt(r, c) { return this.ddram[this.addrAt(r, c)]; }

  cursorPos() {
    if (this.cg) return null;
    for (let r = 0; r < 2; r++) for (let c = 0; c < 16; c++) if (this.addrAt(r, c) === this.ac) return [r, c];
    return null;
  }
}

// ---------- DHT11 / DHT22 ----------
// 5 byte data: kelembapan, suhu, checksum.
export function dhtBytes(tipe, suhu, lembap) {
  let b;
  if (tipe === 'DHT22') {
    const h = Math.round(Math.max(0, Math.min(100, lembap)) * 10);
    const t = Math.round(Math.max(-40, Math.min(80, suhu)) * 10);
    const ta = Math.abs(t);
    b = [h >> 8, h & 255, ((ta >> 8) & 0x7f) | (t < 0 ? 0x80 : 0), ta & 255];
  } else {
    const h = Math.round(Math.max(20, Math.min(90, lembap)));
    const t = Math.max(0, Math.min(50, suhu));
    b = [h, 0, Math.floor(t), Math.round((t - Math.floor(t)) * 10)];
  }
  b.push((b[0] + b[1] + b[2] + b[3]) & 255);
  return b;
}

// Jadwal sinyal balasan DHT setelah Arduino melepas sinyal mulai: [[mikrodetik dari sekarang, level]], level null = dilepas.
export function dhtSchedule(bytes) {
  const out = [];
  let t = 30;
  out.push([t, 0]); t += 80;
  out.push([t, 1]); t += 80;
  for (const byte of bytes) {
    for (let i = 7; i >= 0; i--) {
      out.push([t, 0]); t += 50;
      out.push([t, 1]); t += (byte >> i) & 1 ? 70 : 26;
    }
  }
  out.push([t, 0]); t += 50;
  out.push([t, null]);
  return out;
}
