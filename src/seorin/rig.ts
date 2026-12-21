import * as PIXI from 'pixi.js';
import type { Character, Pose } from '../character';
import { smoothStep } from '../motion';
import { bindAngle, neck, lip, portraitFace, toRest } from './geometry';
import atlasURL from './atlas.webp';
import regions from './regions.json';
import landmarks from './landmarks.json';

type Part = keyof typeof regions;
const clamp = (n: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n));
const radians = Math.PI / 180;
const sin = Math.sin(bindAngle), cos = Math.cos(bindAngle);

// Damped spring in seconds, stable across 30/60/120 Hz.
class Spring {
  constructor(public x = 0) {}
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

// ── 입체감: 얼굴을 원통으로 보고 고개를 돌린다 ──
// 정면 원화 한 장을 파츠마다 다른 깊이로 옮겨 3/4 각도처럼 보이게 한다.
// 좌표는 눈높이를 수평으로 맞춘 rest 공간(PSD 픽셀) 기준.
const CX = portraitFace.x, CY = 420;          // 얼굴 회전축 (두 눈 사이 아래)
const R = 150, RV = 175;                       // 가로·세로 원통 반지름
const TURN = 0.3, NOD = 0.17;                  // yaw=1(30°)일 때 화면상 회전량(rad)
export function turnShift(rx: number, ry: number, yaw: number, pitch: number, depth = 0): [number, number] {
  const th = yaw * TURN, ph = pitch * NOD;
  const u = clamp((rx - CX) / R, -0.95, 0.95), v = clamp((ry - CY) / RV, -0.95, 0.95);
  const a = Math.asin(u), b = Math.asin(v);
  const dx = R * (Math.sin(clamp(a + th, -1.5, 1.5)) - u) + depth * Math.sin(th);
  const dy = RV * (Math.sin(clamp(b - ph, -1.5, 1.5)) - v) - depth * Math.sin(ph);
  return [dx, dy];
}
// 가로 압축: 돌아가는 쪽은 좁아지고 반대쪽은 넓어진다 (눈·입 파츠용)
function foreshorten(rx: number, yaw: number) {
  const u = clamp((rx - CX) / R, -0.95, 0.95), a = Math.asin(u);
  return clamp(Math.cos(clamp(a + yaw * TURN, -1.5, 1.5)) / Math.cos(a), 0.78, 1.12);
}
// 원화의 하관(입·턱)이 얼굴 중심선보다 오른쪽으로 치우쳐 있어 가운데로 옮긴다.
// 입술은 통째로 약 11px, 턱끝은 약 14px. 볼 쪽으로 갈수록 부드럽게 사라진다.
export function symShift(rx: number, ry: number) {
  const amount = ry < 525 ? 11.5 * smoothStep((ry - 428) / 34) : 11.5 + 2.5 * smoothStep((ry - 525) / 55);
  const across = 1 - smoothStep((Math.abs(rx - 556) - 70) / 55);
  const below = 1 - smoothStep((ry - 640) / 40);
  return -amount * across * below;
}
// 오른쪽(화면 기준) 턱선이 왼쪽보다 8~13px 넓어 각져 보인다 → 왼쪽 V라인에 맞춰 안쪽으로.
// 표: [y, 오른쪽 턱선까지 거리, 당길 양]  (symShift 적용 후 rest 좌표, 그림에서 직접 읽은 값)
const JAW: [number, number, number][] = [[495,118,0],[515,99,-4],[530,84,-7],[545,69,-10],[560,52,-12],[572,34,-10],[585,12,-6],[598,4,0]];
export function jawShift(rx: number, ry: number) {
  if (rx <= CX || ry <= JAW[0][0] || ry >= JAW[JAW.length-1][0]) return 0;
  let i = 1; while (ry > JAW[i][0]) i++;
  const [y0, w0, d0] = JAW[i-1], [y1, w1, d1] = JAW[i], f = (ry - y0) / (y1 - y0);
  const half = w0 + (w1 - w0) * f, pull = d0 + (d1 - d0) * f;
  const t = (rx - CX) / half;
  return t <= 1 ? pull * t : pull * (1 - smoothStep((rx - CX - half) / 60));
}
// rest 공간 이동량 → 파츠 로컬(기울어진 PSD) 이동량
const toLocal = (dx: number, dy: number): [number, number] => [dx * cos + dy * sin, dy * cos - dx * sin];
const nose = (rx: number, ry: number) => 22 * Math.exp(-(((rx - 548) / 42) ** 2 + ((ry - 420) / 52) ** 2));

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
  // Both lids close around the iris. A smile also raises the lower lid.
  let drop = 0, rise = 0;
  const heightAt = (x: number, y: number) => {
    const upper = along(points, x, 1), lower = along(points, x, 2);
    const span = lower - upper;
    const weight = clamp((y - upper) / Math.max(0.1, span));
    const reach = clamp(1 - Math.max(upper - y, y - lower, 0) / 28);
    return y + ((1 - weight) * drop - weight * rise) * span * reach;
  };
  const center = { x, y };
  const restC = toRest(x, y);
  eye.pivot.set(center.x, center.y);
  return (p: Pose, yaw: number, pitch: number) => {
    const open = clamp(p[`ParamEye${side}Open`]);
    const smile = clamp(p[`ParamEye${side}Smile`]);
    const squint = smile * .115;
    rise = (1-open) * .14 + squint * open;
    drop = (1-open) * .86;
    const visible = smoothStep((open - .055) / .115);
    const [tx, ty] = turnShift(restC.x, restC.y, yaw, pitch, -4);
    const [lx, ly] = toLocal(tx, ty - k*yaw*1.1);
    eye.position.set(center.x + lx, center.y + ly);
    eye.scale.x = foreshorten(restC.x, yaw);
    const lookX = p.ParamEyeBallX*10.4, lookY = -p.ParamEyeBallY*5.6;
    iris.position.set(x + lookX*cos + lookY*sin, y + lookY*cos - lookX*sin);
    // The closed-eye paint already covers the lashes. Fading both layers at
    // once would expose bare skin for a frame when the eyes reopen.
    window.visible = lid.plane.visible = visible > 0;
    closed.alpha = 1 - visible;
    closed.y = y + (side === 'L' ? 5 : -1) - smile*1.8;
    brow.y = by - (p[`ParamBrow${side}Y`] - 0.25)*8 - smile + k*yaw*1.6;
    brow.rotation = k * (0.057*(p[`ParamBrow${side}Angle`] - .2) + .06*(p[`ParamBrow${side}Form`] - .3));
    if (visible > 0) {
      lid.deform((_u,_v,i,xy) => {
        xy[i+1] = heightAt(xy[i]+lid.plane.x, xy[i+1]+lid.plane.y) - lid.plane.y;
      });
      outline.length = 0;
      for (const [px, top] of points) outline.push(px, heightAt(px,top)-1.3);
      for (let i=points.length-1; i>=0; --i) outline.push(points[i][0], heightAt(points[i][0],points[i][2])+1.3);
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
  inside.plane.tint = 0xb67b86;
  const upper = parts.mesh(lips, 'UpperLip', 31, 25);
  const lower = parts.mesh(lips, 'LowerLip', 31, 25);
  const smile = parts.sprite(lips, 'Smile');
  const location = new PIXI.Point(lip.x,lip.y);
  const lipRest = toRest(lip.x, lip.y);
  const [sx, sy] = toLocal(symShift(lipRest.x, lipRest.y), 0);   // 입 전체를 얼굴 중심선으로
  lips.pivot.set(lip.x, lip.y);
  const jaw = new Spring(), trailingCorner = new Spring(.4);
  return {
    global: () => lips.toGlobal(location),
    update(p: Pose, yaw: number, pitch: number, dt: number) {
      const opening = clamp(jaw.move(clamp(p.ParamMouthOpenY),dt,39,.89));
      const form = clamp(p.ParamMouthForm,-1,1);
      const tuck = clamp((-form-.22)*1.5)*(1-opening);
      const follow = trailingCorner.move(form,dt,21,.96);
      const [tx, ty] = turnShift(lipRest.x + symShift(lipRest.x, lipRest.y), lipRest.y, yaw, pitch, 10);
      const [lx, ly] = toLocal(tx, ty);
      lips.position.set(lip.x + sx + lx, lip.y + sy + ly);
      lips.scale.x = foreshorten(lipRest.x, yaw);
      smile.alpha = smoothStep((form-.76)/.22) * (1-smoothStep(opening/.25));
      const gap = 21*opening;
      const width = 1 - opening*.075 - tuck*.06 + Math.max(0,form-.42)*.085;
      // Both lips share the original curved seam; the top teeth stay with the upper lip.
      function map(px:number, py:number, v:number, i:number, xy:PIXI.ITypedArray) {
        const seam = along(landmarks.lip,px,1);
        const f = clamp((px-547)/44,-1,1);
        const span = 1-f*f;
        const weight = clamp(1-Math.abs(py-seam)/48);
        const lift = (form + (follow-form)*(1-f)*.5 - .42)*5.7;
        const shift = ((v-.12)*gap*span - lift*f*f
          - tuck * (v ? 3.4 + clamp((py-seam)/13)*3.8 : .55) * span) * weight;
        xy[i] += (px-547)*(width-1)*weight + shift*sin;
        xy[i+1] += shift*cos;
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
      const offset = gap*.38 - tuck*1.5;
      location.set(lip.x + offset*sin, lip.y + offset*cos);
      return opening;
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
  const throat = parts.mesh(body,'Neck',13,13);
  const coat = parts.mesh(body,'CoatAndKnit',27,22);
  const head = view.addChild(new PIXI.Container());
  head.pivot.set(neck.x,neck.y);
  const faceFrame = head.addChild(new PIXI.Container());
  faceFrame.pivot.set(neck.x,neck.y);
  faceFrame.position.set(neck.x,neck.y);
  faceFrame.rotation = -bindAngle;
  const back = parts.mesh(head,'BackHair',23,24);
  const face = parts.mesh(head,'Face',27,29);
  const blushTexture = document.createElement('canvas');
  blushTexture.width = blushTexture.height = 96;
  const g = blushTexture.getContext('2d')!;
  const rose = g.createRadialGradient(48,48,0,48,48,48);
  rose.addColorStop(0,'#ef465e'); rose.addColorStop(1,'rgba(237,65,87,0)');
  g.fillStyle=rose; g.fillRect(0,0,96,96);
  const blushAt = [[434,417],[607,379]];
  const blush = blushAt.map(([x,y])=>{
    const sprite = head.addChild(new PIXI.Sprite(PIXI.Texture.from(blushTexture)));
    sprite.anchor.set(.5); sprite.width=114; sprite.height=62;
    sprite.position.set(x,y); sprite.rotation=-.22;
    return sprite;
  });
  const left=makeEye(parts,head,'L'),right=makeEye(parts,head,'R');
  const mouth=makeMouth(parts,head);
  const hair=(['FringeL','FringeR','WispL','WispR'] as const).map(id=>parts.mesh(head,id,9,13));
  const moon=parts.sprite(head,'Moon');
  const pearl=parts.sprite(head,'Pearl',.43,.08);
  const moonAt={x:moon.x,y:moon.y}, pearlAt={x:pearl.x,y:pearl.y};
  const strand=new Spring(), flyaway=new Spring(), pendant=new Spring(-bindAngle);
  const nod=new Spring(), cheeks=new Spring(), chest=new Spring();
  // 고개는 목표를 살짝 지나쳤다 돌아오고(관성), 몸은 한 박자 늦게 따라온다.
  const yawS=new Spring(), pitchS=new Spring(), rollS=new Spring(), torso=new Spring();
  let previous=0, previousYaw=0, time=0;
  return {
    view, faceFrame, face: portraitFace,
    mouth:mouth.global,
    apply(p,dt) {
      time+=dt;
      const yaw=yawS.move(clamp(p.ParamAngleX/30,-1,1),dt,8.5,.6);
      const pitch=pitchS.move(clamp(p.ParamAngleY/20,-1,1),dt,9,.62);
      const roll=rollS.move(clamp(p.ParamAngleZ,-22,22)*radians,dt,8,.64);
      const twist=torso.move(yaw,dt,4.2,.8);   // 어깨는 고개보다 늦게, 조금만
      const swayX=p.ParamBodyAngleX*1.25+twist*9;
      const lift=chest.move((p.ParamBreath-.5)*11,dt,10,.85);
      const headLift=nod.move(lift*.64,dt,8,.86);
      body.position.set(531+swayX,700);
      body.rotation=p.ParamBodyAngleZ*radians*.52;
      // The shoulders rise with the inhale, the waist stays planted.
      coat.deform((u,v,i,xy)=>{
        const upper = smoothStep((.65-v)/.45);
        const collar = smoothStep((xy[i]-370)/65)*smoothStep((488-xy[i])/50)*smoothStep((218-xy[i+1])/100);
        xy[i] += upper*((u-.5)*lift*1.35 + roll*6 + twist*7*(1-Math.abs(u-.5)));
        xy[i+1] -= upper*lift*(.8+.6*Math.abs(u-.5)) + collar*Math.max(0,roll)*108;
      });
      throat.deform((_u,v,i,xy)=>{
        // 턱 밑 그림자는 턱과 같이 옮기고, 목 아래쪽은 몸에 붙어 있게
        // 몸 레이어는 기울어지지 않은 화면 좌표라 rest 좌표와 같다
        const X=xy[i]+throat.plane.x, Y=xy[i+1]+throat.plane.y;
        const top=1-smoothStep((v-.15)/.45);
        xy[i] += roll*6 + yaw*6*(1-v) + (symShift(X,Y) + yaw*22)*top;
        xy[i+1] -= lift*.83;
      });
      head.position.set(neck.x+swayX+yaw*4,neck.y-headLift-pitch*4);
      head.rotation=bindAngle+roll;
      head.scale.x=1-.014*yaw*yaw;
      const speed=clamp((roll-previous + .5*(yaw-previousYaw))/Math.max(dt,.008),-3,3);
      previous=roll; previousYaw=yaw;
      const air=Math.sin(time*1.57)*.75+Math.sin(time*2.53+.55)*.32;
      const sway=strand.move(air+yaw*2.6+roll*7-speed*3.3,dt,9,.68);
      const tips=flyaway.move(air*.75+sway*.8-speed*2.1,dt,13,.57);
      // Keep the chain hanging down in screen space, even in the rest pose.
      pearl.rotation=pendant.move(-head.rotation-view.rotation-speed*.095,dt,12,.52);
      back.deform((u,v,i,xy)=>{
        const tip = v*v * (2*u-1)**2;
        // 뒷머리는 얼굴보다 뒤에 있어 덜 움직인다 (깊이감)
        const r=toRest(xy[i]+back.plane.x,xy[i+1]+back.plane.y);
        const [tx,ty]=turnShift(r.x,r.y,yaw,pitch,-95);
        const [lx,ly]=toLocal(tx*.85,ty*.6);
        xy[i]+=tip*sway*6+lx;
        xy[i+1]+=tip*sway*1.4+ly;
        // Keep the shorter side of the bob over the nape on a deep lean.
        xy[i+1]+=smoothStep((v-.65)/.31)*smoothStep((.52-u)/.25)*Math.max(0,roll)*62;
      });
      const opening=mouth.update(p,yaw,pitch,dt);
      const smile=cheeks.move(clamp(p.ParamMouthForm-.4),dt,13,.86);
      face.deform((u,v,i,xy)=>{
        const x=xy[i]+face.plane.x,y=xy[i+1]+face.plane.y;
        const r=toRest(x,y);
        const cheek=Math.exp(-(((Math.abs(x-519)-82)/45)**2+((y-404)/53)**2));
        const [tx,ty]=turnShift(r.x,r.y,yaw,pitch,nose(r.x,r.y));
        const sx=symShift(r.x,r.y);
        const dx=tx + sx + jawShift(r.x+sx,r.y);
        const dy=ty + 5*opening*smoothStep((y-481)/78) - 4.8*smile*cheek;
        xy[i]+=dx*cos + dy*sin;
        xy[i+1]+=dy*cos - dx*sin;
      });
      blush.forEach((b,n)=>{
        b.alpha=clamp(p.ParamTere)*.09 + smile*.06;
        const [bx,by]=blushAt[n], r=toRest(bx,by);
        const [lx,ly]=toLocal(...turnShift(r.x,r.y,yaw,pitch,0));
        b.position.set(bx+lx,by+ly);
        b.scale.x=(114/96)*foreshorten(r.x,yaw);
      });
      // 귀걸이·귀 장식은 얼굴 가장자리와 함께 돌아간다
      for(const [sp,at] of [[moon,moonAt],[pearl,pearlAt]] as const){
        const r=toRest(at.x,at.y);
        const [lx,ly]=toLocal(...turnShift(r.x,r.y,yaw,pitch,0));
        sp.position.set(at.x+lx,at.y+ly);
      }
      left(p,yaw,pitch); right(p,yaw,pitch);
      hair.forEach(({plane,deform},n)=>deform((u,v,i,xy)=>{
        const bend = Math.sin(Math.PI*u)*v*v;
        // 앞머리는 얼굴보다 앞에 있어 더 크게 움직인다
        const r=toRest(xy[i]+plane.x,xy[i+1]+plane.y);
        const [lx,ly]=toLocal(...turnShift(r.x,r.y,yaw,pitch,26));
        xy[i]+=bend*((n<2?sway*1.2:tips*(n===2?2.6:2))+yaw*(n<2?2:5))+lx;
        xy[i+1]+=bend*sway*.55+ly;
      }));
    },
  };
}
