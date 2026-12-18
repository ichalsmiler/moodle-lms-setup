// Emulator Arduino Uno (ATmega328P, 16 MHz) di atas avr8js.
import {
  CPU, avrInstruction, AVRTimer, timer0Config, timer1Config, timer2Config,
  AVRIOPort, portBConfig, portCConfig, portDConfig, AVRUSART, usart0Config,
  AVRADC, adcConfig, PinState, AVRTWI, twiConfig,
} from '../vendor/avr8js.js';

export const FREQ = 16e6;
export { PinState };

// Nomor pin Arduino -> [port, bit]. D0-7 = PORTD, D8-13 = PORTB, A0-A5 (14-19) = PORTC.
export function pinPort(n) {
  if (n < 8) return ['D', n];
  if (n < 14) return ['B', n - 8];
  return ['C', n - 14];
}

function loadHex(source, target) {
  for (const raw of source.split('\n')) {
    const line = raw.trim();
    if (line[0] !== ':' || line.substr(7, 2) !== '00') continue;
    const bytes = parseInt(line.substr(1, 2), 16);
    const addr = parseInt(line.substr(3, 4), 16);
    for (let i = 0; i < bytes; i++) target[addr + i] = parseInt(line.substr(9 + i * 2, 2), 16);
  }
}

const PORT_PINS = { D: [0, 8], B: [8, 6], C: [14, 6] };

export class AVRRunner {
  constructor(hex) {
    this.flash = new Uint8Array(0x8000);
    loadHex(hex, this.flash);
    this.cpu = new CPU(new Uint16Array(this.flash.buffer));
    this.timers = [timer0Config, timer1Config, timer2Config].map((c) => new AVRTimer(this.cpu, c));
    this.ports = {
      B: new AVRIOPort(this.cpu, portBConfig),
      C: new AVRIOPort(this.cpu, portCConfig),
      D: new AVRIOPort(this.cpu, portDConfig),
    };
    this.usart = new AVRUSART(this.cpu, usart0Config, FREQ);
    this.adc = new AVRADC(this.cpu, adcConfig);
    // I2C (Wire): perangkat dicari lewat i2cDevice(alamat), diisi oleh Simulation.
    this.twi = new AVRTWI(this.cpu, twiConfig, FREQ);
    this.i2cDevice = null;
    let cur = null;
    const twi = this.twi;
    twi.eventHandler = {
      start: () => { cur = null; twi.completeStart(); },
      stop: () => { cur?.stop?.(); cur = null; twi.completeStop(); },
      connectToSlave: (addr, write) => {
        cur = this.i2cDevice ? this.i2cDevice(addr) : null;
        cur?.start?.(write);
        twi.completeConnect(!!cur);
      },
      writeByte: (v) => { twi.completeWrite(cur ? cur.write(v) !== false : false); },
      readByte: () => { twi.completeRead(cur?.read ? cur.read() : 0xff); },
    };
    this.rxQueue = [];
    this.usart.onRxComplete = () => this.pumpRx();
    this.onPinChange = null;
    // Catatan per pin untuk menghitung duty cycle (PWM), frekuensi (tone) dan lebar pulsa (servo).
    this.pins = Array.from({ length: 20 }, () => ({
      level: 0, mode: PinState.Input, last: 0, high: 0, rises: 0, riseAt: 0, pulseUs: 0, pulseAt: -1e12,
    }));
    this.frameStart = 0;
    for (const name of Object.keys(this.ports)) {
      this.ports[name].addListener(() => this.portChanged(name));
    }
  }

  portChanged(name) {
    const [base, count] = PORT_PINS[name];
    const port = this.ports[name];
    const c = this.cpu.cycles;
    let changed = false;
    for (let b = 0; b < count; b++) {
      const p = this.pins[base + b];
      const st = port.pinState(b);
      const lvl = st === PinState.High ? 1 : 0;
      if (st !== p.mode) { p.mode = st; changed = true; }
      if (lvl !== p.level) {
        if (p.level) {
          p.high += c - p.last;
          p.pulseUs = (c - p.riseAt) / 16;
          p.pulseAt = c;
        } else {
          p.rises++;
          p.period = c - p.riseAt;
          p.riseAt = c;
        }
        p.level = lvl;
        p.last = c;
        changed = true;
      }
    }
    if (changed && this.onPinChange) this.onPinChange();
  }

  isOutput(n) {
    const m = this.pins[n].mode;
    return m === PinState.High || m === PinState.Low;
  }

  isPullUp(n) { return this.pins[n].mode === PinState.InputPullUp; }

  setInput(n, value) {
    const [p, b] = pinPort(n);
    this.ports[p].setPin(b, value);
  }

  setAnalog(ch, volts) { this.adc.channelValues[ch] = volts; }

  run(cycles) {
    const cpu = this.cpu;
    const end = cpu.cycles + cycles;
    while (cpu.cycles < end) {
      avrInstruction(cpu);
      cpu.tick();
    }
  }

  // Statistik pin sejak frame sebelumnya: duty (0..1), frekuensi (Hz), pulsa terakhir (us).
  collect() {
    const c = this.cpu.cycles;
    const span = Math.max(1, c - this.frameStart);
    const out = this.pins.map((p) => {
      if (p.level) { p.high += c - p.last; p.last = c; }
      const stat = {
        duty: Math.min(1, p.high / span),
        // Frekuensi dari jarak antar-tepi naik (akurat untuk nada), hanya kalau ada pulsa di frame ini.
        freq: p.rises > 1 && p.period > 0 ? FREQ / p.period : p.rises / (span / FREQ),
        pulseUs: c - p.pulseAt < FREQ * 0.06 ? p.pulseUs : 0,
      };
      p.high = 0;
      p.rises = 0;
      return stat;
    });
    this.frameStart = c;
    return out;
  }

  serialWrite(text) {
    for (const b of new TextEncoder().encode(text)) this.rxQueue.push(b);
    this.pumpRx();
  }

  pumpRx() {
    if (this.rxQueue.length && this.usart.writeByte(this.rxQueue[0])) this.rxQueue.shift();
  }
}
