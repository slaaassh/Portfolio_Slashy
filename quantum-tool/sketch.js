/**
 * Quantum Glyph — Swarm Wave (p5.js)
 *
 * - movimento ondulatorio tipo stormo
 * - muri (barriere) disegnabili
 * - Pins: punti forza (attrazione/repulsione) posizionabili dall’utente dentro il box
 *
 * UX Pins:
 * - Tool = Pins
 * - click: aggiunge un pin (con forza/raggio correnti)
 * - drag: sposta il pin più vicino
 * - ALT + click: cancella pin più vicino
 */

let anchorCenter, stageBounds;

let particles = [];
let walls = [];
let pins = []; // <-- sostituisce attractors

let drawing = false;
let currentStroke = [];
let frozen = false;

// tool
let tool = "walls"; // "walls" | "pins"
let draggingPinIndex = -1;

// spatial hash (se in futuro vuoi flocking vero)
let grid = new Map();
let cellSize = 22;

// Parametri
const P = {
  pointSize: 2,
  count: 5000,
  boxW: 520,
  boxH: 620,
  wallThick: 14,
  wave: 1.2,

  // guide tipografiche (display)
  baseline: 0.75,
  xHeight: 0.52,
  capHeight: 0.28,
  ascender: 0.15,
  descender: 0.88,
  sideBearingL: 0.12,
  sideBearingR: 0.88,

  // pins UI defaults
  pinsCount: 4,
  pinForce: 2.0,   // + attrazione, - repulsione
  pinRange: 120
};

function positionStage() {
  const panel = document.querySelector(".panel").getBoundingClientRect();
  const compact = width <= 720;
  const left = compact ? 8 : panel.right + 12;
  const top = compact ? panel.bottom + 8 : 10;
  const right = width - 8;
  const bottom = height - (compact ? 44 : 10);
  stageBounds = { w: Math.max(50, right - left), h: Math.max(50, bottom - top) };
  anchorCenter = createVector((left + right) * 0.5, (top + bottom) * 0.5);
}

function setup() {
  const c = createCanvas(windowWidth, windowHeight);
  c.parent("canvasWrap");
  pixelDensity(1);

  setupUI();
  resetField();
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  positionStage();
}

function setupUI() {
  hookRange("pointSize", "vPointSize", v => {
    P.pointSize = v;
    cellSize = max(18, P.pointSize * 10);
  }, 0);

  hookRange("count", "vCount", v => { P.count = v; resetField(); }, 0);
  hookRange("boxW", "vBoxW", v => { P.boxW = v; resetField(); }, 0);
  hookRange("boxH", "vBoxH", v => { P.boxH = v; resetField(); }, 0);
  hookRange("wallThick", "vWall", v => P.wallThick = v, 0);
  hookRange("wave", "vWave", v => P.wave = v, 2);

  // tool
  const toolSel = document.getElementById("toolSelect");
  const vTool = document.getElementById("vTool");
  const setTool = () => {
    tool = toolSel.value;
    vTool.textContent = tool;
  };
  toolSel.addEventListener("change", setTool);
  setTool();

  // pins controls
  hookRange("pinsCount", "vPinsCount", v => {
    P.pinsCount = v;
    syncPinsCount();
  }, 0);

  hookRange("pinForce", "vPinForce", v => (P.pinForce = v), 1);
  hookRange("pinRange", "vPinRange", v => (P.pinRange = v), 0);

  document.getElementById("clearPinsBtn").addEventListener("click", () => { pins = []; });
  document.getElementById("randomPinsBtn").addEventListener("click", () => { pins = []; makeRandomPins(P.pinsCount); });

  document.getElementById("resetBtn").addEventListener("click", resetField);
  document.getElementById("clearWallsBtn").addEventListener("click", () => { walls = []; currentStroke = []; });

  document.getElementById("freezeBtn").addEventListener("click", () => frozen = true);
  document.getElementById("unfreezeBtn").addEventListener("click", () => frozen = false);

  document.getElementById("exportBtn").addEventListener("click", exportSVG);
}

function hookRange(id, labelId, onChange, decimals = 2) {
  const el = document.getElementById(id);
  const lab = document.getElementById(labelId);
  const update = () => {
    const v = parseFloat(el.value);
    lab.textContent = decimals === 0 ? String(v.toFixed(0)) : String(v.toFixed(decimals));
    onChange(v);
  };
  el.addEventListener("input", update);
  update();
}

/* ---------------------------
   INIT
---------------------------- */

function resetField() {
  particles = [];
  positionStage();

  const b = getGlyphBox();
  const pad = 10;

  for (let i = 0; i < P.count; i++) {
    const x = random(b.x + pad, b.x + b.w - pad);
    const y = random(b.y + pad, b.y + b.h - pad);
    particles.push(new Particle(x, y, i));
  }

  // mantieni pinsCount: se già esistono li preservo, altrimenti li genero
  if (pins.length === 0) {
    makeRandomPins(P.pinsCount);
  } else {
    // clamp pins dentro box se box cambia
    for (const pin of pins) clampPinToBox(pin);
    syncPinsCount(); // in caso lo slider sia diverso
  }
}

function makeRandomPins(n) {
  const b = getGlyphBox();
  const pad = 14;
  for (let i = 0; i < n; i++) {
    const x = random(b.x + pad, b.x + b.w - pad);
    const y = random(b.y + pad, b.y + b.h - pad);
    pins.push(new Pin(x, y, P.pinForce, P.pinRange));
  }
}

function syncPinsCount() {
  // aggiunge o rimuove pins per matchare P.pinsCount
  const target = int(P.pinsCount);
  if (pins.length < target) {
    makeRandomPins(target - pins.length);
  } else if (pins.length > target) {
    pins = pins.slice(0, target);
  }
}

function getGlyphBox() {
  const cx = anchorCenter.x;
  const cy = anchorCenter.y;
  const scale = Math.min(1, stageBounds.w / P.boxW, stageBounds.h / P.boxH);
  const w = P.boxW * scale, h = P.boxH * scale;
  return { x: cx - w * 0.5, y: cy - h * 0.5, w, h, cx, cy };
}

function getGuides() {
  const b = getGlyphBox();
  return {
    baseline: b.y + b.h * P.baseline,
    xHeight: b.y + b.h * P.xHeight,
    capHeight: b.y + b.h * P.capHeight,
    ascender: b.y + b.h * P.ascender,
    descender: b.y + b.h * P.descender,
    leftSB: b.x + b.w * P.sideBearingL,
    rightSB: b.x + b.w * P.sideBearingR,
  };
}

/* ---------------------------
   MAIN LOOP
---------------------------- */

function draw() {
  background(0);

  drawGlyphBox();
  drawGuides();
  drawWalls();

  // particelle
  noStroke();
  fill(255);
  rectMode(CENTER);

  for (let i = 0; i < particles.length; i++) {
    particles[i].step();
    particles[i].draw();
  }

  // pins sopra (feedback)
  for (let i = 0; i < pins.length; i++) {
    pins[i].draw(i === draggingPinIndex);
  }

  // preview stroke muri
  if (tool === "walls" && currentStroke.length > 1) {
    stroke(255, 140);
    strokeWeight(max(1, P.wallThick * 0.15));
    noFill();
    beginShape();
    for (const v of currentStroke) vertex(v.x, v.y);
    endShape();
  }

  // hint rapido tool
  const b = getGlyphBox();
  noStroke();
  fill(255, 70);
  textSize(11);
  textAlign(LEFT, TOP);
  text(`tool: ${tool}`, b.x, b.y - 18);
}

/* ---------------------------
   PINS
---------------------------- */

class Pin {
  constructor(x, y, force, range) {
    this.pos = createVector(x, y);
    this.force = force; // + attr, - rep
    this.range = range;
  }

  draw(active = false) {
    const s = active ? 10 : 8;

    // colore: attrazione più chiaro, repulsione più “rossa”
    if (this.force >= 0) {
      fill(255, 255, 255, 200);
    } else {
      fill(255, 80, 80, 210);
    }
    noStroke();
    circle(this.pos.x, this.pos.y, s);

    // range ring
    noFill();
    stroke(180, 180, 180, 70);
    if (this.force < 0) stroke(255, 80, 80, 50);
    strokeWeight(1);
    circle(this.pos.x, this.pos.y, this.range * 2);

    // forza ring (solo feedback)
    noFill();
    stroke(255, 255, 255, 35);
    if (this.force < 0) stroke(255, 80, 80, 35);
    circle(this.pos.x, this.pos.y, 18 + abs(this.force) * 14);
  }
}

function clampPinToBox(pin) {
  const b = getGlyphBox();
  const pad = 10;
  pin.pos.x = constrain(pin.pos.x, b.x + pad, b.x + b.w - pad);
  pin.pos.y = constrain(pin.pos.y, b.y + pad, b.y + b.h - pad);
}

function nearestPinIndex(x, y, maxDist = 18) {
  let best = -1;
  let bestD2 = maxDist * maxDist;

  for (let i = 0; i < pins.length; i++) {
    const dx = pins[i].pos.x - x;
    const dy = pins[i].pos.y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = i;
    }
  }
  return best;
}

/* ---------------------------
   PARTICLE
---------------------------- */

class Particle {
  constructor(x, y, id) {
    this.pos = createVector(x, y);
    this.vel = p5.Vector.random2D().mult(random(0.3, 1.2));
    this.id = id;
  }

  step() {
    if (frozen) { this.vel.mult(0); return; }

    const wind = waveWind(this.pos.x, this.pos.y);
    const temp = p5.Vector.random2D().mult(0.5);

    // forza combinata dai pins
    const field = pinFieldAt(this.pos.x, this.pos.y);

    this.vel.add(wind);
    this.vel.add(temp);
    this.vel.add(field);

    const maxSpeed = 20;
    this.vel.limit(maxSpeed);
    this.vel.mult(0.95);

    this.pos.add(this.vel);

    containInGlyphBox(this);
    collideWithWalls(this);
  }

  draw() {
    circle(this.pos.x, this.pos.y, P.pointSize);
  }
}

function pinFieldAt(x, y) {
  // restituisce un vettore di accelerazione dovuto ai pins
  const out = createVector(0, 0);

  for (const pin of pins) {
    const dx = pin.pos.x - x;
    const dy = pin.pos.y - y;
    const d2 = dx * dx + dy * dy;

    const r = pin.range;
    const r2 = r * r;

    if (d2 > 0.0001 && d2 < r2) {
      const d = sqrt(d2);

      // direzione: verso il pin
      const dirx = dx / d;
      const diry = dy / d;

      // falloff morbido (più forte vicino al centro)
      const k = 1 - (d / r);
      const fall = k * k;

      // forza: + = attrazione, - = repulsione
      const f = pin.force * 0.08 * fall;

      out.x += dirx * f;
      out.y += diry * f;
    }
  }

  return out;
}

/* ---------------------------
   WIND
---------------------------- */

function waveWind(x, y) {
  const t = frameCount * 0.02;

  const wx = sin(t * 1.2 + x * 0.006 + y * 0.002) + 0.6 * sin(t * 0.8 + y * 0.008);
  const wy = cos(t * 1.1 + y * 0.006 - x * 0.002) + 0.6 * cos(t * 0.75 + x * 0.008);

  const amp = 0.01 * P.wave;

  const swoopAng = t * 0.35 + sin(t * 0.7 + (x + y) * 0.001) * 0.8;
  const swoop = createVector(cos(swoopAng), sin(swoopAng)).mult(0.06 * P.wave);

  const v = createVector(wx, wy).mult(amp);
  v.add(swoop);

  return v;
}

/* ---------------------------
   CONTAINMENT + WALLS
---------------------------- */

function containInGlyphBox(p) {
  const b = getGlyphBox();
  const r = P.pointSize * 0.5 + 6;

  if (p.pos.x < b.x + r) { p.pos.x = b.x + r; p.vel.x *= -0.85; }
  if (p.pos.x > b.x + b.w - r) { p.pos.x = b.x + b.w - r; p.vel.x *= -0.85; }
  if (p.pos.y < b.y + r) { p.pos.y = b.y + r; p.vel.y *= -0.85; }
  if (p.pos.y > b.y + b.h - r) { p.pos.y = b.y + b.h - r; p.vel.y *= -0.85; }
}

function drawWalls() {
  if (walls.length === 0) return;
  stroke(255, 90);
  strokeWeight(1.2);
  for (const seg of walls) line(seg.a.x, seg.a.y, seg.b.x, seg.b.y);
}

/* ---- input handling: tool-aware ---- */

function mousePressed(event) {
  // blocca interazione sopra pannello
  if (event && event.target.tagName !== "CANVAS") return;

  const b = getGlyphBox();
  const inBox = (mouseX >= b.x && mouseX <= b.x + b.w && mouseY >= b.y && mouseY <= b.y + b.h);
  if (!inBox) return;

  if (tool === "walls") {
    drawing = true;
    currentStroke = [createVector(mouseX, mouseY)];
    return;
  }

  if (tool === "pins") {
    // ALT + click => delete nearest
    if (keyIsDown(ALT)) {
      const idx = nearestPinIndex(mouseX, mouseY, 28);
      if (idx !== -1) {
        pins.splice(idx, 1);
        // aggiorna slider count coerentemente
        P.pinsCount = pins.length;
        const el = document.getElementById("pinsCount");
        el.value = String(P.pinsCount);
        document.getElementById("vPinsCount").textContent = String(P.pinsCount);
      }
      return;
    }

    // se clicchi vicino a un pin => drag move
    const idx = nearestPinIndex(mouseX, mouseY, 18);
    if (idx !== -1) {
      draggingPinIndex = idx;
      return;
    }

    // altrimenti aggiungi nuovo pin con parametri correnti
    pins.push(new Pin(mouseX, mouseY, P.pinForce, P.pinRange));
    clampPinToBox(pins[pins.length - 1]);

    P.pinsCount = pins.length;
    const el = document.getElementById("pinsCount");
    el.value = String(P.pinsCount);
    document.getElementById("vPinsCount").textContent = String(P.pinsCount);
  }
}

function mouseDragged(event) {
  const box = getGlyphBox();
  if (event && event.target.tagName !== "CANVAS") return;

  if (tool === "walls") {
    if (!drawing) return;

    const v = createVector(constrain(mouseX, box.x, box.x + box.w), constrain(mouseY, box.y, box.y + box.h));
    const last = currentStroke[currentStroke.length - 1];

    if (p5.Vector.dist(v, last) > 2) {
      walls.push({ a: { x: last.x, y: last.y }, b: { x: v.x, y: v.y } });
      currentStroke.push(v);
    }
    return;
  }

  if (tool === "pins") {
    if (draggingPinIndex === -1) return;
    const pin = pins[draggingPinIndex];
    pin.pos.set(mouseX, mouseY);
    clampPinToBox(pin);
  }
}

function mouseReleased() {
  drawing = false;
  currentStroke = [];
  draggingPinIndex = -1;
}

/* ---------------------------
   BOX + GUIDES (display)
---------------------------- */

function drawGlyphBox() {
  const b = getGlyphBox();
  push();
  rectMode(CORNER);
  noFill();
  stroke(180, 180, 180, 85);
  strokeWeight(1);
  rect(b.x, b.y, b.w, b.h, 14);
  stroke(180, 180, 180, 30);
  line(b.cx, b.y, b.cx, b.y + b.h);
  line(b.x, b.cy, b.x + b.w, b.cy);
  pop();
}

function drawGuides() {
  const b = getGlyphBox();
  const g = getGuides();

  push();
  strokeWeight(1);
  stroke(180, 180, 180, 60);
  line(g.leftSB, b.y, g.leftSB, b.y + b.h);
  line(g.rightSB, b.y, g.rightSB, b.y + b.h);

  stroke(180, 180, 180, 120);
  line(b.x, g.baseline, b.x + b.w, g.baseline);
  stroke(180, 180, 180, 80);
  line(b.x, g.xHeight, b.x + b.w, g.xHeight);
  stroke(180, 180, 180, 60);
  line(b.x, g.capHeight, b.x + b.w, g.capHeight);
  stroke(180, 180, 180, 35);
  line(b.x, g.ascender, b.x + b.w, g.ascender);
  line(b.x, g.descender, b.x + b.w, g.descender);
  pop();

  push();
  textFont("system-ui");
  textSize(11);
  fill(210, 210, 210, 110);
  noStroke();
  const topY = b.y - 14;
  textAlign(CENTER, BOTTOM);
  text("LSB", g.leftSB, topY);
  text("RSB", g.rightSB, topY);
  textAlign(LEFT, CENTER);
  const ratio = (b.w / b.h).toFixed(2);
  fill(210, 210, 210, 90);
  text(`W/H ${ratio}`, b.x + b.w + 12, b.y + 12);
  pop();
}

/* ---------------------------
   EXPORT SVG
---------------------------- */

function exportSVG() {
  const w = width, h = height;

  let svg = '';
  svg += `<?xml version="1.0" encoding="UTF-8"?>\n`;
  svg += `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">\n`;
  svg += `<rect width="100%" height="100%" fill="white"/>\n`;

  const s = P.pointSize;
  const r = s / 2;

  svg += `<g fill="black">\n`;
  for (const p of particles) {
    svg += `<circle cx="${p.pos.x.toFixed(2)}" cy="${p.pos.y.toFixed(2)}" r="${r.toFixed(2)}"/>\n`;
  }
  svg += `</g>\n`;

  if (walls.length > 0) {
    svg += `<g stroke="rgba(0,0,0,0.15)" stroke-width="1" fill="none">\n`;
    for (const seg of walls) {
      svg += `<line x1="${seg.a.x.toFixed(2)}" y1="${seg.a.y.toFixed(2)}" x2="${seg.b.x.toFixed(2)}" y2="${seg.b.y.toFixed(2)}"/>\n`;
    }
    svg += `</g>\n`;
  }

  svg += `</svg>\n`;
  downloadText(svg, `quantum-glyph-${safeStamp()}.svg`, "image/svg+xml;charset=utf-8");
}

function safeStamp() {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

function downloadText(text, filename, mime) {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/* ---------------------------
   WALL COLLISION HELPERS
---------------------------- */

function collideWithWalls(p) {
  const r = (P.wallThick * 0.5) + (P.pointSize * 0.5);

  for (let i = 0; i < walls.length; i++) {
    const seg = walls[i];
    const a = seg.a, b = seg.b;

    const hit = closestPointOnSegment(p.pos.x, p.pos.y, a.x, a.y, b.x, b.y);
    const dx = p.pos.x - hit.x;
    const dy = p.pos.y - hit.y;
    const d2 = dx * dx + dy * dy;

    if (d2 < r * r) {
      const d = sqrt(max(d2, 0.0001));
      const nx = dx / d, ny = dy / d;

      const push = (r - d) + 0.6;
      p.pos.x += nx * push;
      p.pos.y += ny * push;

      const vdot = p.vel.x * nx + p.vel.y * ny;
      p.vel.x = p.vel.x - 2 * vdot * nx;
      p.vel.y = p.vel.y - 2 * vdot * ny;

      p.vel.mult(0.80);
    }
  }
}

function closestPointOnSegment(px, py, ax, ay, bx, by) {
  const abx = bx - ax, aby = by - ay;
  const apx = px - ax, apy = py - ay;
  const ab2 = abx * abx + aby * aby;

  let t = 0;
  if (ab2 > 0) t = (apx * abx + apy * aby) / ab2;
  t = constrain(t, 0, 1);

  return { x: ax + abx * t, y: ay + aby * t };
}
