import * as PIXI from 'pixi.js';
import type { Character, Pose } from '../character';
import atlasURL from './atlas.webp';
import regions from './regions.json';
import landmarks from './landmarks.json';

type Part = keyof typeof regions;
const clamp = (n: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n));
const radians = Math.PI / 180;
const center = 499, eyeY = 349;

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

// regions.json: atlas x/y/w/h, then placement x/y/w/h on the 1024 × 1536 PSD.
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

// All positions use the same tilted portrait. Preserve the difference between
// the two eyelids instead of mirroring one across a vertical face axis.
function along(points: number[][], x: number, column: number) {
  let i = 1;
  while (i < points.length - 1 && x > points[i][0]) i++;
  const a = points[i-1], b = points[i];
  return a[column] + (b[column] - a[column]) * clamp((x - a[0]) / (b[0] - a[0]));
}

function makeEye(parts: Parts, parent: PIXI.Container, side: 'L' | 'R') {
  const points = landmarks[side];
  const k = side === 'L' ? -1 : 1;
  const eye = parent.addChild(new PIXI.Container());
  const window = eye.addChild(new PIXI.Container());
  parts.sprite(window, `White${side}`);
  const iris = parts.sprite(window, `Iris${side}`);
  const x = iris.x, y = iris.y;
  const clip = eye.addChild(new PIXI.Graphics());
  window.mask = clip;
  const lid = parts.mesh(eye, `Eye${side}`, 33, 23);
  const closed = parts.sprite(eye, `Closed${side}`);
  const brow = parts.sprite(eye, `Brow${side}`);
  const by = brow.y;
  const tear = eye.addChild(new PIXI.Graphics());
  tear.beginFill(0xb6d8fb, 0.65).drawEllipse(0,0,2.5,5).endFill();
  tear.beginFill(0xffffff, 0.95).drawCircle(-1,-2,1).endFill();
  const outline: number[] = [];
  // Vertical displacement of the upper lid. The iris keeps its full diameter.
  let drop = 0;
  const heightAt = (x: number, y: number) => {
    const upper = along(points, x, 1), lower = along(points, x, 2);
    const span = lower - upper;
    const reach = y < upper ? clamp(1 - (upper-y)/27) : clamp((lower-y)/Math.max(0.1,span));
    return y + drop * span * reach;
  };
  return (p: Pose, yaw: number, pitch: number) => {
    const open = clamp(p[`ParamEye${side}Open`]);
    const smile = clamp(p[`ParamEye${side}Smile`]);
    drop = (1-open) ** 1.55;
    const visible = clamp((open-0.18)/0.25);
    eye.position.set(11*yaw, -5*pitch - k*yaw*1.1);
    iris.position.set(x + p.ParamEyeBallX*11 - p.ParamEyeBallY*1.4,
      y - p.ParamEyeBallY*5.8 - p.ParamEyeBallX*2.6);
    window.alpha = lid.plane.alpha = visible;
    closed.alpha = 1 - visible;
    brow.y = by - (p[`ParamBrow${side}Y`] - 0.25)*6 - smile;
    brow.rotation = k * (0.041*(p[`ParamBrow${side}Angle`] - .2) + .049*(p[`ParamBrow${side}Form`] - .3));
    if (visible > 0) {
      lid.deform((_u,_v,i,xy) => {
        xy[i+1] = heightAt(xy[i]+lid.plane.x, xy[i+1]+lid.plane.y) - lid.plane.y;
      });
      outline.length = 0;
      for (const [px, top] of points) outline.push(px, heightAt(px,top)-1.3);
      for (let i=points.length-1; i>=0; --i) outline.push(points[i][0], points[i][2]+1.3);
      clip.clear().beginFill(0xffffff).drawPolygon(outline).endFill();
    }
    tear.alpha = clamp(p.ParamTear);
    const edge = k < 0 ? points[0] : points[points.length-1];
    tear.position.set(edge[0]-k*4,edge[2]+6+tear.alpha*11);
  };
}

function makeMouth(parts: Parts, parent: PIXI.Container) {
  const lips = parent.addChild(new PIXI.Container());
  const inside = parts.mesh(lips, 'MouthInside', 25, 5);
  const upper = parts.mesh(lips, 'UpperLip', 31, 25);
  const lower = parts.mesh(lips, 'LowerLip', 31, 25);
  const smile = parts.sprite(lips, 'Smile');
  const location = new PIXI.Point(548,490);
  let opening = 0;
  return {
    global: () => lips.toGlobal(location),
    update(p: Pose, yaw: number, pitch: number, dt: number) {
      opening += (clamp(p.ParamMouthOpenY) - opening) * (1 - Math.exp(-dt * 29));
      const form = clamp(p.ParamMouthForm,-1,1);
      const tuck = clamp((-form-.22)*1.5)*(1-opening);
      const lift = (form-.44)*3.1;
      lips.position.set(yaw*12, -pitch*6.3);
      smile.alpha = clamp((form-.78)*5)*clamp(1-opening*6);
      upper.plane.alpha = lower.plane.alpha = 1-smile.alpha;
      const gap = 23*opening;
      const width = 1 - opening*.07 - tuck*.045;
      // Both lips share the original curved seam; the top teeth stay with the upper lip.
      function map(px:number, py:number, v:number, i:number, xy:PIXI.ITypedArray) {
        const seam = along(landmarks.lip,px,1);
        const f = clamp((px-547)/44,-1,1);
        const span = 1-f*f;
        const weight = clamp(1-Math.abs(py-seam)/48);
        xy[i] += (px-547)*(width-1)*weight;
        xy[i+1] += ((v-.16)*gap*span - lift*f*f)*weight
          - tuck * (v ? 3.4 + clamp((py-seam)/13)*3.8 : .55) * span * weight;
      }
      for (const part of [upper,lower]) {
        part.deform((_u,_v,i,xy) => map(xy[i]+part.plane.x,xy[i+1]+part.plane.y,part===lower?1:0,i,xy));
      }
      inside.plane.visible = gap > .35;
      if (inside.plane.visible) inside.deform((u,v,i,xy) => {
        const px = 503 + u*88;
        const seam = along(landmarks.lip,px,1);
        xy[i] = px - inside.plane.x;
        xy[i+1] = seam - inside.plane.y + (v-.5)*3;
        map(px,seam,v,i,xy);
      });
      location.set(548,490 + gap*.34 - tuck*1.5);
    },
  };
}

export async function createSeorin(): Promise<Character> {
  const image = new Image();
  image.src = atlasURL;
  await image.decode();
  const parts = new Parts(PIXI.BaseTexture.from(image, { mipmap: PIXI.MIPMAP_MODES.OFF }));
  const view = new PIXI.Container();
  const body = view.addChild(new PIXI.Container());
  body.pivot.set(531,700);
  parts.sprite(body,'Neck');
  parts.sprite(body,'CoatAndKnit');
  const head = view.addChild(new PIXI.Container());
  head.pivot.set(548,531);
  const back = parts.mesh(head,'BackHair',23,24);
  const face = parts.mesh(head,'Face',27,29);
  const blushTexture = document.createElement('canvas');
  blushTexture.width = blushTexture.height = 96;
  const g = blushTexture.getContext('2d')!;
  const rose = g.createRadialGradient(48,48,0,48,48,48);
  rose.addColorStop(0,'#ef465e'); rose.addColorStop(1,'rgba(237,65,87,0)');
  g.fillStyle=rose; g.fillRect(0,0,96,96);
  const blush = [[434,417],[607,379]].map(([x,y])=>{
    const sprite = head.addChild(new PIXI.Sprite(PIXI.Texture.from(blushTexture)));
    sprite.anchor.set(.5); sprite.width=114; sprite.height=62;
    sprite.position.set(x,y); sprite.rotation=-.22;
    return sprite;
  });
  const left=makeEye(parts,head,'L'),right=makeEye(parts,head,'R');
  const mouth=makeMouth(parts,head);
  const hair=(['FringeL','FringeR','WispL','WispR'] as const).map(id=>parts.mesh(head,id,9,13));
  parts.sprite(head,'Moon');
  const pearl=parts.sprite(head,'Pearl',.43,.08);
  const strand=new Spring(),pendant=new Spring();
  let previous=0,time=0;
  return {
    view, face: { x:center, y:eyeY, h:400, lipOffsetX:49 },
    mouth:mouth.global,
    apply(p,dt) {
      time+=dt;
      const yaw=clamp(p.ParamAngleX/30,-1,1);
      const pitch=clamp(p.ParamAngleY/20,-1,1);
      const roll=(p.ParamAngleZ+2)*radians*.54;
      const swayX=p.ParamBodyAngleX*.9, lift=(p.ParamBreath-.5)*5;
      body.position.set(531+swayX,700-lift);
      body.rotation=(p.ParamBodyAngleZ+1)*radians*.33;
      body.scale.set(1+lift*.0007,1+lift*.0005);
      head.position.set(548+swayX+yaw*5,531-lift-pitch*3.5);
      head.rotation=roll;
      head.scale.x=1-.014*yaw*yaw;
      const speed=(roll-previous)/Math.max(dt,.008);
      previous=roll;
      const sway=strand.move(Math.sin(time*1.5)*1.2+yaw*3-speed*11,dt,8,.62);
      // The bind pose already has the original head tilt. Gravity acts only on the added roll.
      pearl.rotation=pendant.move(-roll-view.rotation-speed*.29,dt,10,.44);
      back.deform((u,v,i,xy)=>{
        const tip = v*v * (2*u-1)**2;
        xy[i]+=tip*sway*2.6;
        xy[i+1]+=tip*sway*.7;
      });
      face.deform((u,v,i,xy)=>{
        const x=xy[i]+face.plane.x,y=xy[i+1]+face.plane.y;
        const envelope=clamp((x-345)/74)*clamp((685-x)/90)*clamp((y-147)/164)*clamp((573-y)/76);
        const nose=Math.exp(-(((x-525)/57)**2+((y-421)/55)**2));
        xy[i]+=yaw*envelope*(11.8+5.5*nose);
        xy[i+1]+=-pitch*envelope*5.6 + 3.6*p.ParamMouthOpenY*clamp((y-481)/70);
      });
      for(const b of blush)b.alpha=clamp(p.ParamTere)*.09;
      left(p,yaw,pitch); right(p,yaw,pitch); mouth.update(p,yaw,pitch,dt);
      hair.forEach(({deform},n)=>deform((u,v,i,xy)=>{
        const bend = Math.sin(Math.PI*u)*v*v;
        xy[i]+=bend*(sway*(n<2?.62:1.45)+yaw*(n<2?1:3));
        xy[i+1]+=bend*sway*.29;
      }));
    },
  };
}
