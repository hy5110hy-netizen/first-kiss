// node uvdump.cjs model.moc3 out.json id...  -> uvs, indices, rest vertices (canvas px) per drawable
const fs = require('fs'); const { load } = require('./core.cjs');
const [moc, out, ...ids] = process.argv.slice(2); const m = load(moc); const D = m.drawables, P = m.parameters;
for (let i = 0; i < P.count; i++) P.values[i] = P.defaultValues[i]; m.update();
const c = m.canvasinfo, res = {};
for (const id of ids) { const i = D.ids.indexOf(id); const v = D.vertexPositions[i], px = [];
  for (let k = 0; k < v.length; k += 2) px.push(c.CanvasOriginX + v[k] * c.PixelsPerUnit, c.CanvasOriginY - v[k + 1] * c.PixelsPerUnit);
  res[id] = { uv: Array.from(D.vertexUvs[i]), idx: Array.from(D.indices[i]), v: px, tex: D.textureIndices[i] }; }
fs.writeFileSync(out, JSON.stringify(res)); console.log(Object.keys(res));
