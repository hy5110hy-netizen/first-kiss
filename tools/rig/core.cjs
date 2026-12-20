// Loads the Cubism Core in Node with a minimal browser stub.
const fs = require('fs'), vm = require('vm'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../../node_modules/live2dcubismcore/live2dcubismcore.min.js'), 'utf8');
const ctx = { console, document: { currentScript: { src: '' } }, window: {}, self: {}, location: { href: '' }, setTimeout, clearTimeout, performance, TextDecoder, WebAssembly, Uint8Array, Float32Array };
ctx.window = ctx; ctx.self = ctx; ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(src + '\n;globalThis.Live2DCubismCore = Live2DCubismCore;', ctx);
const Core = ctx.Live2DCubismCore;
function load(mocPath) {
  const buf = fs.readFileSync(mocPath);
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  const moc = Core.Moc.fromArrayBuffer(ab);
  if (!moc) throw Error('moc load failed ' + mocPath);
  return Core.Model.fromMoc(moc);
}
module.exports = { Core, load };
