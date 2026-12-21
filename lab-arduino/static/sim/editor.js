// Kanvas perakitan: menaruh komponen, menggeser, memutar, menyambung kabel, zoom dan geser tampilan.
import { PARTS, partSVG, pinPos, pinLabel } from './parts.js?v=15';

const NS = 'http://www.w3.org/2000/svg';
const GRID = 10;
const snap = (v) => Math.round(v / GRID) * GRID;
const WIRE_COLORS = ['#1d9b4c', '#2a6fdb', '#e67700', '#c2255c', '#7048e8', '#0c8599', '#e6b800'];

// Jalur kabel selalu mendatar/tegak: pasangan titik yang miring diberi sudut.
// Ruas pertama keluar dari pin tegak dulu, ruas terakhir masuk ke pin tegak juga (seperti kaki komponen).
export function orthoPath(pts) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const p = out[out.length - 1];
    const q = pts[i];
    if (p[0] !== q[0] && p[1] !== q[1]) {
      const last = i === pts.length - 1 && pts.length > 2;
      out.push(last ? [q[0], p[1]] : [p[0], q[1]]);
    }
    out.push(q);
  }
  return out;
}

function cleanPath(pts) {
  const out = [];
  for (const p of pts) {
    const q = out[out.length - 1];
    if (q && q[0] === p[0] && q[1] === p[1]) continue;
    out.push([p[0], p[1]]);
  }
  for (let i = out.length - 2; i > 0; i--) {
    const [a, b, c] = [out[i - 1], out[i], out[i + 1]];
    if ((a[0] === b[0] && b[0] === c[0]) || (a[1] === b[1] && b[1] === c[1])) out.splice(i, 1);
  }
  return out;
}

export class CircuitEditor {
  constructor(svg, circuit, opts = {}) {
    this.svg = svg;
    this.circuit = circuit;
    this.opts = opts; // onChange(kind), onSelect(sel), onPress(partId, down), onStatus(text)
    this.view = { x: -40, y: -40, k: 1 };
    this.sel = null; // {kind:'part'|'wire', id}
    this.drawing = null; // kabel yang sedang dibuat
    this.running = false;
    this.wireColor = null; // warna kabel baru (null = bergiliran)
    this.layers = {};
    for (const name of ['parts', 'wires', 'temp']) {
      const g = document.createElementNS(NS, 'g');
      g.setAttribute('class', 'layer-' + name);
      svg.appendChild(g);
      this.layers[name] = g;
    }
    this.els = new Map();
    this.bind();
    this.renderAll();
    this.applyView();
  }

  setCircuit(circuit, fit = true) {
    this.circuit = circuit;
    this.sel = null;
    this.cancelWire();
    this.renderAll();
    this.opts.onSelect?.(null);
    if (fit) this.fit(); else this.applyView();
  }

  nextId(prefix) {
    let i = 1;
    const ids = new Set([...this.circuit.parts.map((p) => p.id), ...this.circuit.wires.map((w) => w.id)]);
    while (ids.has(prefix + i)) i++;
    return prefix + i;
  }

  // ---------- Render ----------
  renderAll() {
    this.layers.parts.innerHTML = '';
    this.layers.wires.innerHTML = '';
    this.els.clear();
    // Breadboard selalu di bawah komponen lain.
    for (const p of this.circuit.parts) if (PARTS[p.type].board) this.renderPart(p);
    for (const p of this.circuit.parts) if (!PARTS[p.type].board) this.renderPart(p);
    this.renderWires();
  }

  renderPart(p) {
    const def = PARTS[p.type];
    let g = this.els.get(p.id);
    if (!g) {
      g = document.createElementNS(NS, 'g');
      g.dataset.part = p.id;
      g.setAttribute('class', 'part part-' + p.type + (def.interactive ? ' interaktif' : ''));
      if (def.board) this.layers.parts.insertBefore(g, this.layers.parts.firstChild);
      else this.layers.parts.appendChild(g);
      this.els.set(p.id, g);
    }
    g.innerHTML = partSVG(p) + `<rect class="sel-box" x="-6" y="-6" width="${def.w + 12}" height="${def.h + 12}" rx="6"/>`;
    this.placePart(p);
    g.classList.toggle('terpilih', this.sel?.kind === 'part' && this.sel.id === p.id);
    def.update?.(g, {}, p.props);
  }

  placePart(p) {
    const def = PARTS[p.type];
    const g = this.els.get(p.id);
    g.setAttribute('transform', `translate(${p.x} ${p.y}) rotate(${p.rot || 0} ${def.w / 2} ${def.h / 2})`);
  }

  updateVisuals(rt) {
    for (const p of this.circuit.parts) {
      const def = PARTS[p.type];
      if (def.update) def.update(this.els.get(p.id), rt[p.id] || {}, p.props);
    }
  }

  partById(id) { return this.circuit.parts.find((p) => p.id === id); }

  wirePoints(w) {
    const pa = this.partById(w.a.part);
    const pb = this.partById(w.b.part);
    if (!pa || !pb) return null;
    const a = pinPos(pa, w.a.pin);
    const b = pinPos(pb, w.b.pin);
    if (!a || !b) return null;
    return orthoPath([a, ...(w.pts || []), b]);
  }

  renderWires() {
    const layer = this.layers.wires;
    layer.innerHTML = '';
    for (const w of this.circuit.wires) {
      const pts = this.wirePoints(w);
      if (!pts) continue;
      const d = pts.map((p) => p.join(',')).join(' ');
      const g = document.createElementNS(NS, 'g');
      g.dataset.wire = w.id;
      const sel = this.sel?.kind === 'wire' && this.sel.id === w.id;
      g.setAttribute('class', 'wire' + (sel ? ' terpilih' : ''));
      let html = `<polyline class="wire-hit" points="${d}"/><polyline class="wire-line" points="${d}" stroke="${w.color}"/>`
        + `<circle cx="${pts[0][0]}" cy="${pts[0][1]}" r="3" fill="${w.color}"/><circle cx="${pts[pts.length - 1][0]}" cy="${pts[pts.length - 1][1]}" r="3" fill="${w.color}"/>`;
      // Kabel terpilih: titik belok (seret untuk memindah, klik dua kali untuk menghapus) dan
      // titik tengah tiap ruas (seret untuk membuat belokan baru). Sejak 2026-12-21.
      if (sel) {
        const r = 5 / Math.max(0.6, this.view.k);
        for (let i = 0; i < pts.length - 1; i++) {
          const mx = (pts[i][0] + pts[i + 1][0]) / 2;
          const my = (pts[i][1] + pts[i + 1][1]) / 2;
          if (Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]) > 4 * r) {
            html += `<circle class="wire-handle tengah" data-seg="${i}" cx="${mx}" cy="${my}" r="${r * 0.8}"><title>Seret untuk membelokkan kabel</title></circle>`;
          }
        }
        for (let i = 1; i < pts.length - 1; i++) {
          html += `<circle class="wire-handle belok" data-bend="${i}" cx="${pts[i][0]}" cy="${pts[i][1]}" r="${r}"><title>Seret untuk memindah belokan, klik dua kali untuk menghapus</title></circle>`;
        }
      }
      g.innerHTML = html;
      layer.appendChild(g);
    }
  }

  // Bentuk kabel sekarang (termasuk belokan otomatis) dijadikan titik belok tetap supaya bisa diubah.
  fixWirePoints(w) {
    const pts = this.wirePoints(w);
    if (pts) w.pts = pts.slice(1, -1).map(([x, y]) => [x, y]);
    return w.pts;
  }

  // Setelah diubah: buang titik dobel dan titik di tengah garis lurus.
  tidyWire(w) {
    const pts = this.wirePoints(w);
    if (pts) w.pts = cleanPath(pts).slice(1, -1);
  }

  straightenWire(id) {
    const w = this.circuit.wires.find((x) => x.id === id);
    if (w) { w.pts = []; this.renderWires(); this.changed('posisi'); }
  }

  applyView() {
    const r = this.svg.getBoundingClientRect();
    const { x, y, k } = this.view;
    this.svg.setAttribute('viewBox', `${x} ${y} ${Math.max(1, r.width) / k} ${Math.max(1, r.height) / k}`);
  }

  fit() {
    const ps = this.circuit.parts;
    const r = this.svg.getBoundingClientRect();
    if (!ps.length || !r.width) { this.view = { x: -40, y: -40, k: 1 }; this.applyView(); return; }
    let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
    for (const p of ps) {
      const d = PARTS[p.type];
      const s = Math.max(d.w, d.h);
      x0 = Math.min(x0, p.x - (s - d.w) / 2); y0 = Math.min(y0, p.y - (s - d.h) / 2);
      x1 = Math.max(x1, p.x + d.w + (s - d.w) / 2); y1 = Math.max(y1, p.y + d.h + (s - d.h) / 2);
    }
    const pad = 50;
    const k = Math.min(2, Math.max(0.3, Math.min(r.width / (x1 - x0 + pad * 2), r.height / (y1 - y0 + pad * 2))));
    this.view = { k, x: (x0 + x1) / 2 - r.width / k / 2, y: (y0 + y1) / 2 - r.height / k / 2 };
    this.applyView();
  }

  zoom(f, cx, cy) {
    const { x, y, k } = this.view;
    const nk = Math.min(3, Math.max(0.25, k * f));
    if (cx === undefined) {
      const r = this.svg.getBoundingClientRect();
      cx = r.left + r.width / 2;
      cy = r.top + r.height / 2;
    }
    const p = this.toWorld(cx, cy);
    this.view = { k: nk, x: p[0] - (p[0] - x) * (k / nk), y: p[1] - (p[1] - y) * (k / nk) };
    this.applyView();
    if (this.sel?.kind === 'wire') this.renderWires();
  }

  toWorld(clientX, clientY) {
    const r = this.svg.getBoundingClientRect();
    return [this.view.x + (clientX - r.left) / this.view.k, this.view.y + (clientY - r.top) / this.view.k];
  }

  // ---------- Ubah rangkaian ----------
  addPart(type) {
    const def = PARTS[type];
    const r = this.svg.getBoundingClientRect();
    const c = this.toWorld(r.left + r.width / 2, r.top + r.height / 2);
    const n = this.circuit.parts.length % 5;
    const p = {
      id: this.nextId(type === 'uno' ? 'uno' : type),
      type, x: snap(c[0] - def.w / 2 + n * 20), y: snap(c[1] - def.h / 2 + n * 20), rot: 0,
      props: { ...(def.defaults || {}) },
    };
    this.circuit.parts.push(p);
    this.snapToBoard(p);
    this.renderPart(p);
    this.select({ kind: 'part', id: p.id });
    this.changed('topologi');
    return p;
  }

  removeSelected() {
    if (!this.sel) return;
    if (this.sel.kind === 'part') {
      const id = this.sel.id;
      this.circuit.parts = this.circuit.parts.filter((p) => p.id !== id);
      this.circuit.wires = this.circuit.wires.filter((w) => w.a.part !== id && w.b.part !== id);
      this.els.get(id)?.remove();
      this.els.delete(id);
    } else {
      this.circuit.wires = this.circuit.wires.filter((w) => w.id !== this.sel.id);
    }
    this.select(null);
    this.renderWires();
    this.changed('topologi');
  }

  rotateSelected() {
    if (this.sel?.kind !== 'part') return;
    const p = this.partById(this.sel.id);
    p.rot = ((p.rot || 0) + 90) % 360;
    this.snapToBoard(p);
    this.placePart(p);
    this.renderWires();
    this.changed('posisi');
  }

  setProp(partId, k, v) {
    const p = this.partById(partId);
    if (!p) return;
    p.props[k] = v;
    this.renderPart(p);
    this.changed('properti');
  }

  setWireColor(id, color) {
    const w = this.circuit.wires.find((x) => x.id === id);
    if (w) { w.color = color; this.renderWires(); this.changed('posisi'); }
  }

  select(sel) {
    this.sel = sel;
    for (const [id, g] of this.els) g.classList.toggle('terpilih', sel?.kind === 'part' && sel.id === id);
    this.renderWires();
    this.opts.onSelect?.(sel);
  }

  changed(kind) { this.opts.onChange?.(kind); }

  // ---------- Breadboard ----------
  boardHoles(except) {
    const holes = [];
    for (const b of this.circuit.parts) {
      if (!PARTS[b.type].board || b === except) continue;
      for (const pin of PARTS[b.type].pins) holes.push(pinPos(b, pin.id));
    }
    return holes;
  }

  // Kalau kaki komponen dekat lubang breadboard, geser sedikit supaya kaki tepat di lubang (otomatis tersambung).
  snapToBoard(p) {
    if (PARTS[p.type].board) return;
    const holes = this.boardHoles();
    if (!holes.length) return;
    let best = null;
    for (const pin of PARTS[p.type].pins) {
      const [x, y] = pinPos(p, pin.id);
      for (const [hx, hy] of holes) {
        const d = (hx - x) ** 2 + (hy - y) ** 2;
        if (d <= 49 && (!best || d < best.d)) best = { d, dx: hx - x, dy: hy - y };
      }
    }
    if (best) { p.x += best.dx; p.y += best.dy; }
  }

  // Komponen yang kakinya menancap di breadboard b (ikut berpindah saat breadboard digeser).
  partsOnBoard(b) {
    const holes = new Set(PARTS[b.type].pins.map((pin) => pinPos(b, pin.id).map(Math.round).join(',')));
    return this.circuit.parts.filter((p) => !PARTS[p.type].board
      && PARTS[p.type].pins.some((pin) => holes.has(pinPos(p, pin.id).map(Math.round).join(','))));
  }

  // ---------- Kabel ----------
  startWire(partId, pin) {
    this.drawing = { a: { part: partId, pin }, pts: [] };
    this.opts.onStatus?.('Klik pin tujuan. Klik area kosong untuk membuat belokan, Esc untuk batal.');
  }

  finishWire(partId, pin) {
    const d = this.drawing;
    if (!d || (d.a.part === partId && d.a.pin === pin)) { this.cancelWire(); return; }
    const label = (pinLabel(this.partById(d.a.part), d.a.pin) + ' ' + pinLabel(this.partById(partId), pin)).toUpperCase();
    // Warna pilihan di panel Kabel; kalau tidak dipilih, bergiliran.
    let color = this.wireColor || WIRE_COLORS[this.circuit.wires.length % WIRE_COLORS.length];
    if (label.includes('GND') || label.includes('−')) color = '#222222';
    else if (/5V|VCC|V\+/.test(label)) color = '#d62828';
    const w = { id: this.nextId('w'), a: d.a, b: { part: partId, pin }, pts: d.pts, color };
    this.circuit.wires.push(w);
    this.cancelWire();
    this.renderWires();
    this.changed('topologi');
  }

  cancelWire() {
    this.drawing = null;
    this.layers.temp.innerHTML = '';
    this.opts.onStatus?.('');
  }

  drawTemp(world) {
    const d = this.drawing;
    const a = pinPos(this.partById(d.a.part), d.a.pin);
    const pts = orthoPath([a, ...d.pts, world]);
    this.layers.temp.innerHTML = `<polyline class="wire-temp" points="${pts.map((p) => p.join(',')).join(' ')}"/>`;
  }

  // Pin terdekat dari titik dunia, dalam jarak `px` piksel layar (supaya pin kecil mudah diklik).
  nearestPin(world, px) {
    const max = px / this.view.k;
    let best = null;
    let bestD = max * max;
    const maxHole = Math.min(max, 3.5 / this.view.k) ** 2;
    for (const p of this.circuit.parts) {
      const board = PARTS[p.type].board;
      for (const pin of PARTS[p.type].pins) {
        const [x, y] = pinPos(p, pin.id);
        const d = (x - world[0]) ** 2 + (y - world[1]) ** 2;
        if (board && d > maxHole) continue;
        // Kaki komponen didahulukan daripada lubang breadboard di bawahnya.
        if (d < bestD || (d === bestD && !board)) { bestD = d; best = { part: p.id, pin: pin.id }; }
      }
    }
    return best;
  }

  // ---------- Event ----------
  bind() {
    const svg = this.svg;
    let drag = null;

    svg.addEventListener('pointerdown', (e) => {
      if (e.button === 2) { this.cancelWire(); return; }
      if (e.button !== 0) return;
      const world = this.toWorld(e.clientX, e.clientY);
      // Titik belok kabel terpilih didahulukan daripada pin di dekatnya.
      const handle = !this.drawing && e.target.closest('.wire-handle');
      if (handle) {
        const w = this.circuit.wires.find((x) => x.id === handle.closest('.wire').dataset.wire);
        const inner = this.fixWirePoints(w);
        if (handle.dataset.seg !== undefined) {
          // Ruas digeser utuh tegak lurus arahnya, jadi kabel tetap lurus mendatar/tegak.
          // Ruas yang menempel di pin diberi titik baru di pin supaya pin tetap tersambung.
          const full = this.wirePoints(w);
          const s = +handle.dataset.seg;
          const horiz = full[s][1] === full[s + 1][1];
          let j = s - 1;
          if (s === 0) { inner.unshift([...full[0]]); j = 0; }
          if (s + 1 === full.length - 1) inner.push([...full[full.length - 1]]);
          drag = { wire: w, seg: { j, k: j + 1, horiz }, moved: false };
        } else {
          drag = { wire: w, i: +handle.dataset.bend - 1, moved: false };
        }
        svg.setPointerCapture(e.pointerId);
        e.preventDefault();
        return;
      }
      const pinEl = e.target.closest('.pin');
      const partEl = e.target.closest('.part');
      const wireEl = e.target.closest('.wire');

      // Klik tepat di pin, atau (saat memasang kabel) cukup dekat dengan pin.
      const near = this.nearestPin(world, this.drawing ? 9 : 5);
      const hit = near || (pinEl && partEl ? { part: partEl.dataset.part, pin: pinEl.dataset.pin } : null);
      if (hit) {
        if (this.drawing) this.finishWire(hit.part, hit.pin);
        else this.startWire(hit.part, hit.pin);
        e.preventDefault();
        return;
      }
      if (this.drawing) {
        this.drawing.pts.push([snap(world[0]), snap(world[1])]);
        this.drawTemp(world);
        return;
      }
      if (partEl) {
        const p = this.partById(partEl.dataset.part);
        if (this.running && p.type === 'button') {
          this.opts.onPress?.(p.id, true);
          drag = { press: p.id };
          svg.setPointerCapture(e.pointerId);
          return;
        }
        this.select({ kind: 'part', id: p.id });
        drag = { part: p, dx: world[0] - p.x, dy: world[1] - p.y, moved: false };
        if (PARTS[p.type].board) drag.riders = this.partsOnBoard(p).map((q) => [q, q.x - p.x, q.y - p.y]);
        svg.setPointerCapture(e.pointerId);
        return;
      }
      if (wireEl) {
        this.select({ kind: 'wire', id: wireEl.dataset.wire });
        return;
      }
      this.select(null);
      drag = { pan: true, sx: e.clientX, sy: e.clientY, vx: this.view.x, vy: this.view.y };
      svg.setPointerCapture(e.pointerId);
      svg.classList.add('geser');
    });

    svg.addEventListener('pointermove', (e) => {
      const world = this.toWorld(e.clientX, e.clientY);
      if (this.drawing) this.drawTemp(world);
      if (!drag) return;
      if (drag.wire) {
        const pts = drag.wire.pts;
        if (drag.seg) {
          const { j, k, horiz } = drag.seg;
          const ax = horiz ? 1 : 0;
          const v = snap(world[ax]);
          if (pts[j][ax] !== v || pts[k][ax] !== v) {
            pts[j][ax] = v; pts[k][ax] = v;
            drag.moved = true;
            this.renderWires();
          }
        } else {
          // Titik belok: menempel ke garis titik tetangga (jarak <= 8) supaya ruasnya lurus.
          const full = [this.wirePoints({ ...drag.wire, pts: [] })[0], ...pts, null];
          const ends = this.wirePoints(drag.wire);
          full[full.length - 1] = ends[ends.length - 1];
          const i = drag.i + 1;
          let x = snap(world[0]);
          let y = snap(world[1]);
          for (const n of [full[i - 1], full[i + 1]]) {
            if (Math.abs(n[0] - world[0]) <= 8) x = n[0];
            if (Math.abs(n[1] - world[1]) <= 8) y = n[1];
          }
          const old = pts[drag.i];
          if (old[0] !== x || old[1] !== y) {
            pts[drag.i] = [x, y];
            drag.moved = true;
            this.renderWires();
          }
        }
      } else if (drag.pan) {
        this.view.x = drag.vx - (e.clientX - drag.sx) / this.view.k;
        this.view.y = drag.vy - (e.clientY - drag.sy) / this.view.k;
        this.applyView();
      } else if (drag.part) {
        const p = drag.part;
        const ox = p.x;
        const oy = p.y;
        p.x = snap(world[0] - drag.dx);
        p.y = snap(world[1] - drag.dy);
        this.snapToBoard(p);
        if (p.x !== ox || p.y !== oy) {
          drag.moved = true;
          this.placePart(p);
          for (const [q, dx, dy] of drag.riders || []) { q.x = p.x + dx; q.y = p.y + dy; this.placePart(q); }
          this.renderWires();
        }
      }
    });

    const end = () => {
      if (drag?.press) this.opts.onPress?.(drag.press, false);
      if (drag?.wire) { this.tidyWire(drag.wire); this.renderWires(); }
      if (drag?.moved) this.changed('posisi');
      drag = null;
      svg.classList.remove('geser');
    };
    svg.addEventListener('pointerup', end);
    svg.addEventListener('pointercancel', end);
    svg.addEventListener('contextmenu', (e) => e.preventDefault());
    svg.addEventListener('dblclick', (e) => {
      const h = e.target.closest('.wire-handle.belok');
      if (!h) return;
      const w = this.circuit.wires.find((x) => x.id === h.closest('.wire').dataset.wire);
      w.pts.splice(+h.dataset.bend - 1, 1);
      this.tidyWire(w);
      this.renderWires();
      this.changed('posisi');
    });

    svg.addEventListener('wheel', (e) => {
      e.preventDefault();
      const partEl = e.target.closest('.part');
      const p = partEl && this.partById(partEl.dataset.part);
      const def = p && PARTS[p.type];
      if (def?.wheel && !e.ctrlKey) {
        const prop = def.props.find((x) => x.key === def.wheel);
        const step = (prop.max - prop.min) / 50;
        const v = Math.max(prop.min, Math.min(prop.max, Math.round((+p.props[def.wheel] || 0) - Math.sign(e.deltaY) * step)));
        this.setProp(p.id, def.wheel, v);
        this.select({ kind: 'part', id: p.id });
        return;
      }
      this.zoom(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX, e.clientY);
    }, { passive: false });

    new ResizeObserver(() => this.applyView()).observe(svg);
  }
}
