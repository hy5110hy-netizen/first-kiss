import * as PIXI from 'pixi.js';
import type { Character, Pose } from '../character';
import atlasURL from './atlas.webp';
import regions from './regions.json';

type Part = keyof typeof regions;
const clamp = (n: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n));
const radians = Math.PI / 180;
const center = 850;
const eyeY = 536;

// Damped spring in seconds, stable across 30/60/120 Hz.
class Spring {
  x = 0;
  private v = 0;
  move(target: number, dt: number, frequency: number, damping: number) {
    let left = Math.min(dt, 0.1);
    while (left > 0) {
      const h = Math.min(1 / 120, left);
      this.v += ((target - this.x) * frequency ** 2 - 2 * damping * frequency * this.v) * h;
      this.x += h * this.v;
      left -= h;
    }
    return this.x;
  }
}

// regions.json: atlas x/y/w/h, then placement x/y/w/h on the 1700 × 2840 PSD.
class Parts {
  constructor(private base: PIXI.BaseTexture) {}
  texture(id: Part) {
    const [x, y, w, h] = regions[id];
    return new PIXI.Texture(this.base, new PIXI.Rectangle(x, y, w, h));
  }
  sprite(parent: PIXI.Container, id: Part, ax = 0.5, ay = 0.5) {
    const [, , , , x, y, w, h] = regions[id];
    const s = parent.addChild(new PIXI.Sprite(this.texture(id)));
    s.name = id;
    s.anchor.set(ax, ay);
    s.position.set(x + w * ax, y + h * ay);
    s.width = w; s.height = h;
    return s;
  }
  // Deform a regular grid from its bind pose each frame. Never accumulate offsets.
  mesh(parent: PIXI.Container, id: Part, nx: number, ny: number) {
    const [, , , , x, y, w, h] = regions[id];
    const plane = parent.addChild(new PIXI.SimplePlane(this.texture(id), nx, ny));
    plane.name = id;
    plane.position.set(x, y);
    const buf = plane.geometry.getBuffer('aVertexPosition');
    buf.static = false;
    const data = buf.data;
    const deform = (fn: (u: number, v: number, i: number, xy: PIXI.ITypedArray) => void) => {
      let i = 0;
      for (let row = 0; row < ny; ++row) for (let col = 0; col < nx; ++col) {
        const u = col / (nx - 1), v = row / (ny - 1);
        data[i] = u * w; data[i+1] = v * h;
        fn(u, v, i, data);
        i += 2;
      }
      buf.update();
    };
    return { plane, deform };
  }
}

function makeEye(parts: Parts, parent: PIXI.Container, id: 'L'|'R') {
  // Sides are named from the viewer's perspective, with the original lighting retained.
  const k = id === 'L' ? -1 : 1, x = center + k * 106;
  const lid = parent.addChild(new PIXI.Container());
  lid.pivot.set(x, eyeY + 24);
  parts.sprite(lid, `Eye${id}`);
  const pupil = parent.addChild(new PIXI.Container());
  parts.sprite(pupil, `IrisFull${id}`);
  parts.sprite(pupil, `Pupil${id}`);
  const cut = lid.addChild(new PIXI.Graphics());
  cut.position.set(x,eyeY);
  cut.scale.set(-k * 0.515, 0.515);
  cut.pivot.set(278,296);
  cut.beginFill(0xffffff).moveTo(139,286).bezierCurveTo(196,270,239,246,305,254)
    .bezierCurveTo(362,259,400,283,426,331).bezierCurveTo(360,319,311,351,242,351)
    .bezierCurveTo(196,351,163,325,139,286).endFill();
  pupil.mask = cut;
  const closed = parts.sprite(parent, `Closed${id}`);
  const brow = parts.sprite(parent, `Brow${id}`);
  const tear = parent.addChild(new PIXI.Graphics());
  tear.beginFill(0xb6d8fb, 0.65).drawEllipse(0,0,4,9).endFill();
  tear.beginFill(0xffffff, 0.95).drawCircle(-1,-3,2).endFill();
  return (p: Pose, turn: number, pitch: number) => {
    const open = clamp(p[`ParamEye${id}Open`]);
    const smile = clamp(p[`ParamEye${id}Smile`]);
    const scale = 1 - k * turn * 0.075;
    const dx = turn * 30, dy = -pitch * 12 - smile * 4;
    const visibility = clamp((open - 0.09) / 0.2);
    lid.position.set(x + dx, eyeY + 24 + dy);
    lid.scale.set(scale, 0.18 + 0.82 * open);
    lid.alpha = pupil.alpha = visibility;
    pupil.position.set(dx + 23 * p.ParamEyeBallX, dy - p.ParamEyeBallY * 13 + (1-open)*4);
    closed.alpha = 1 - visibility;
    closed.position.set(x + dx + k * 20, 550 + dy + 10 * (1 - smile));
    closed.width = 204 * scale;
    brow.position.set(x + dx + k * 3, 465 + dy - p[`ParamBrow${id}Y`] * 14);
    brow.rotation = k * (0.075 * p[`ParamBrow${id}Angle`] + 0.10 * p[`ParamBrow${id}Form`]);
    tear.alpha = clamp(p.ParamTear);
    tear.position.set(x + dx + k * 59, eyeY + dy + 24 + tear.alpha * 20);
  };
}

function makeMouth(parts: Parts, parent: PIXI.Container) {
  const rest = parts.mesh(parent, 'Lips', 19, 7);
  const speaking = parts.mesh(parent, 'Speak', 19, 19);
  let opening = 0;
  const location = new PIXI.Point(center, 758);
  return {
    location,
    update(p: Pose, yaw: number, pitch: number, dt: number) {
      const form = clamp(p.ParamMouthForm, -1, 1);
      opening += (clamp(p.ParamMouthOpenY) - opening) * (1 - Math.exp(-dt * 29));
      const w = 1 + form * 0.1 - Math.abs(yaw) * 0.08;
      const dx = yaw * 27, dy = -pitch * 14;
      const speakingAlpha = clamp(opening * 8);
      rest.plane.alpha = 1 - speakingAlpha;
      speaking.plane.alpha = speakingAlpha;
      location.set(center + dx, 758 + dy + opening * 10);
      // Separate corner lift from jaw opening. Upper teeth stay close to their rest height.
      rest.deform((u, v, i, xy) => {
        const a = 2*u-1;
        xy[i] += dx + a * 74 * (w-1);
        xy[i+1] += dy + (8 - 14 * form) * a*a;
      });
      speaking.deform((u, v, i, xy) => {
        const a = 2*u-1;
        xy[i] += dx + a * 69 * (w*1.045-1);
        const hinge = clamp((v - .30) / .39);
        xy[i+1] += dy + 5 - hinge * 31 * (1 - opening * 1.26) + (7 - form * 15) * a*a;
      });
    },
  };
}

export async function createSeorin(): Promise<Character> {
  const image = new Image();
  image.src = atlasURL;
  await image.decode();
  const parts = new Parts(PIXI.BaseTexture.from(image, { mipmap: PIXI.MIPMAP_MODES.OFF }));
  const view = new PIXI.Container();
  const back = parts.sprite(view, 'BackHair');
  const body = view.addChild(new PIXI.Container());
  body.pivot.set(center, 980);
  parts.sprite(body, 'Neck');
  parts.sprite(body, 'CoatAndKnit');
  const head = view.addChild(new PIXI.Container());
  head.pivot.set(center, 762);
  const face = parts.mesh(head, 'Face', 19, 23);
  const blush = [-1,1].map(k => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d')!;
    const a = g.createRadialGradient(64,64,0,64,64,64);
    a.addColorStop(0,'#f55065'); a.addColorStop(1,'rgba(245,80,101,0)');
    g.fillStyle = a; g.fillRect(0,0,128,128);
    const s = head.addChild(new PIXI.Sprite(PIXI.Texture.from(c)));
    s.anchor.set(0.5); s.width = 184; s.height = 94;
    s.position.set(center + k*141,636);
    return s;
  });
  const left = makeEye(parts, head, 'L'), right = makeEye(parts, head, 'R');
  const lips = makeMouth(parts, head);
  const hair = (['FringeL','FringeR','CurlL','CurlR'] as const).map(id => parts.mesh(head, id, 9, 13));
  const moon = parts.sprite(head,'Moon');
  const pearl = parts.sprite(head,'Pearl',.5,.1);
  const strand = new Spring(), pendant = new Spring();
  let previous = 0, time = 0;

  return {
    view, face: { x: center, y: eyeY, h: 678 },
    mouth: () => head.toGlobal(lips.location),
    apply(p,dt) {
      time += dt;
      const turn = clamp(p.ParamAngleX / 30,-1,1);
      const pitch = clamp(p.ParamAngleY / 20,-1,1);
      const roll = p.ParamAngleZ * radians * 0.62;
      const balance = p.ParamBodyAngleX * 1.6;
      const lift = (p.ParamBreath - 0.5)*9;
      body.position.set(center + balance, 980 - lift);
      body.rotation = p.ParamBodyAngleZ * radians * 0.42;
      body.scale.set(1 + lift * 0.0006, 1 + lift * 0.0005);
      head.position.set(center + balance + turn * 22, 762 - lift - pitch*12);
      head.rotation = roll;
      head.scale.x = 1 - 0.035 * turn*turn;
      const speed = (roll - previous) / Math.max(dt, 0.008);
      previous = roll;
      const sway = strand.move(Math.sin(time * 1.55)*3 + turn*8 - speed*24, dt, 8, .62);
      const swing = pendant.move(-roll - view.rotation - speed*.42, dt, 10, .37);
      back.position.set(head.x - 17 + roll*265 + sway, head.y - 279);
      back.rotation = roll + sway*.0009;
      face.deform((u,v,i,xy) => {
        const relief = Math.sin(Math.PI*u) * Math.sin(Math.PI*v);
        xy[i] += turn * (41 * relief + 20 * v**4);
        xy[i+1] += -pitch*17*relief + 6*p.ParamMouthOpenY*v**4;
      });
      for (const s of blush) s.alpha = clamp(p.ParamTere)*.22;
      left(p,turn,pitch); right(p,turn,pitch);
      lips.update(p,turn,pitch,dt);
      hair.forEach(({deform},j) => deform((u,v,i,xy) => {
        const tip = j < 2 ? v*v : v;
        xy[i] += turn * 21 + tip * sway * (j < 2 ? .85 : 1.4);
        xy[i+1] -= pitch * 10 * (1-v);
      }));
      moon.x = 1116 + turn*6;
      pearl.x = 1071 + turn*10;
      pearl.rotation = swing;
    },
  };
}
