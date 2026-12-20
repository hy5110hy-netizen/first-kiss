// Dumps every drawable's vertices at a set of poses. Usage: node sweep.cjs model.moc3 out.json
const fs = require('fs');
const { load } = require('./core.cjs');
const [mocPath, out] = process.argv.slice(2);
const m = load(mocPath);
const P = m.parameters, D = m.drawables, parts = m.parts;
const ppu = m.canvasinfo.PixelsPerUnit, ox = m.canvasinfo.CanvasOriginX, oy = m.canvasinfo.CanvasOriginY;
const idx = id => P.ids.indexOf(id);
const poses = { rest: {} };
for (const a of [-30, -20, -10, 10, 20, 30]) { poses['x' + a] = { ParamAngleX: a }; poses['y' + a] = { ParamAngleY: a }; }
for (const a of [-30, 30]) for (const b of [-30, 30]) poses[`x${a}y${b}`] = { ParamAngleX: a, ParamAngleY: b };
poses.z30 = { ParamAngleZ: 30 }; poses.bx10 = { ParamBodyAngleX: 10 };
const res = { canvas: m.canvasinfo, params: P.ids.map((id, i) => [id, P.minimumValues[i], P.defaultValues[i], P.maximumValues[i]]),
  parts: parts.ids, partParents: Array.from(parts.parentIndices || []), drawables: [], poses: Object.keys(poses) };
for (let i = 0; i < D.count; i++) res.drawables.push({ id: D.ids[i], part: parts.ids[D.parentPartIndices[i]], order: D.renderOrders ? D.renderOrders[i] : D.drawOrders[i], idx: Array.from(D.indices[i]), v: {}, op: {} });
for (const [name, pose] of Object.entries(poses)) {
  for (let i = 0; i < P.count; i++) P.values[i] = P.defaultValues[i];
  for (const [k, v] of Object.entries(pose)) { const j = idx(k); if (j >= 0) P.values[j] = v; }
  m.update();
  for (let i = 0; i < D.count; i++) {
    const src = D.vertexPositions[i], px = new Array(src.length);
    for (let k = 0; k < src.length; k += 2) { px[k] = +(ox + src[k] * ppu).toFixed(2); px[k + 1] = +(oy - src[k + 1] * ppu).toFixed(2); }
    res.drawables[i].v[name] = px; res.drawables[i].op[name] = +D.opacities[i].toFixed(3);
  }
}
fs.writeFileSync(out, JSON.stringify(res));
console.log(out, D.count, 'drawables', Object.keys(poses).length, 'poses');
