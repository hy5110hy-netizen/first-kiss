import type { Cubism4InternalModel } from 'pixi-live2d-display/cubism4';
import type { Pose } from './character';
import {triangleAnchor} from './attachment';
import {bindTurn} from './turn';
import type { Turn } from './portrait';
import { smoothStep } from './motion';

type Core = Pick<Cubism4InternalModel['coreModel'], 'getDrawableVertices'|'getDrawableVertexIndices'|
  'getDrawableVertexUvs'|'getDrawableVertexCount'|'getDrawableVertexIndexCount'|'getDrawableOpacity'|
  'getDrawableDynamicFlagVertexPositionsDidChange'>;
const center = (a: Float32Array, k: number) => (a[k]+a[k+2]+a[k+4]+a[k+6])*.25;
const unit = (x: number) => Math.min(1,Math.max(0,x));

/** Surface in the model's own units, +Y up. The UV and bind coordinates are
 * both interpolated so the zero pose reproduces the painted layer exactly. */
export function grid(vertices: Float32Array, uv: Float32Array, nx: number, ny: number) {
  if (vertices.length !== 8 || uv.length !== 8) throw Error('4점 눈 파츠의 메시 구성을 확인하세요.');
  const rest = new Float32Array((nx+1)*(ny+1)*2);
  const uvs = new Float32Array(rest.length);
  const indices = new Uint16Array(nx*ny*6);
  for (let j=0; j<=ny; ++j) for (let i=0; i<=nx; ++i) {
    const a=i/nx, b=j/ny, k=j*(nx+1)+i;
    for (let n=0;n<2;++n) {
      const at = (v: Float32Array) =>
        (1-b)*((1-a)*v[n]+a*v[n+2])+b*((1-a)*v[n+4]+a*v[n+6]);
      rest[2*k+n]=at(vertices);
      uvs[2*k+n]=at(uv);
    }
    if (i<nx && j<ny) {
      const below=k+nx+1;
      indices.set([below,k,k+1,k+1,below+1,below],6*(j*nx+i));
    }
  }
  return { rest, uvs, indices, points: rest.slice(), opacity: 1 };
}

// Preserve the thickness of the lashes outside the aperture while the top
// and bottom edges move independently. The outer corners move least.
export function lidHeight(x: number, y: number, open: number, smile: number) {
  const arc = 1 - .75*smoothStep(Math.abs(x)/.25);
  const close = 1 - open;
  const upper = .113*close*arc;
  const lower = (.041*close+.042*smile*open)*arc;
  const t = unit((y+.073)/.171);
  return y+upper*(1-t)-lower*t;
}

export function attachPortraitMesh(core: Core, ids: string[], suffix: {left:string;right:string}, turn?:Turn) {
  // Each instance keeps private output buffers. No writes into Cubism's shared heap.
  const raw=core.getDrawableVertices.bind(core);
  const byId=(key:string) => {
    const index=ids.indexOf(key);
    if(index<0) throw Error('필수 파츠를 찾지 못했습니다 — '+key);
    return index;
  };
  const surfaces: Array<ReturnType<typeof grid> | undefined> = [];
  const eyes = [suffix.left,suffix.right].map((tag, i)=>{
    const iris=byId('IrisFull'+tag);
    const layers=(['Eye','White','IrisFull','Closed'] as const).map(role=>{
      const index=byId(role+tag);
      const n = role==='Eye'?16:role==='White'?10:1;
      const surface=grid(raw(index),core.getDrawableVertexUvs(index),n,n===1?1:role==='Eye'?14:8);
      surfaces[index]=surface;
      return {role,surface};
    });
    return {i,iris, layers, x:center(raw(iris),0), y:center(raw(iris),1),
            open:i?'ParamEyeLOpen':'ParamEyeROpen', smile:i?'ParamEyeLSmile':'ParamEyeRSmile'};
  });
  const [l,r] = eyes;
  const base=Math.atan2(r.y-l.y,r.x-l.x), span=Math.hypot(r.y-l.y,r.x-l.x);
  if (!(span>0)) throw Error('두 눈의 기준점이 겹칩니다.');
  const midX=(r.x+l.x)*.5, midY=(r.y+l.y)*.5;
  const unitPx=span/158;
  const shape=turn && bindTurn(turn);
  // Bind real Cubism layers once. The native pitch, roll, expressions, body
  // and physical simulation continue to supply per-frame vertex positions.
  const face=byId('Face');
  const idsToBind = ['Face','UpperLip','LowerLip','MouthInside','BrowL','BrowR',
    'Cheek','FringeL','FringeR','WispL','WispR','BackHair','Pearl','Moon'];
  const features = shape ? idsToBind.map(id=>{
    const i=byId(id), rest=raw(i), points=rest.slice();
    const mouth=['UpperLip','LowerLip','MouthInside'].includes(id);
    const accessory=id==='Pearl'||id==='Moon';
    // Follow the actual ear triangle. Preserve the pearl's pendulum motion.
    const pin=accessory?triangleAnchor(raw(face), core.getDrawableVertexIndices(face),
      midX+unitPx*(id==='Pearl'?159:205),midY-unitPx*(id==='Pearl'?98:20)):undefined;
    const weights=Array.from({length:rest.length/2},(_,k)=>{
      const x=(rest[2*k]-midX)/unitPx, y=(midY-rest[2*k+1])/unitPx;
      if (accessory) return [0,0,0,0];
      if (mouth) return [0,-98-.18*x,110-.21*x,-4];
      const [front,left,right]=shape(x,y);
      const lift=-9*smoothStep((y+20)/250)*(1-smoothStep((Math.abs(x)-70)/170));
      return [front,left,right,lift];
    });
    return {i,points,weights,pin};
  }) : [];
  const positions = new Map<number,Float32Array>(features.map(f=>[f.i,f.points]));
  surfaces.forEach((s,i)=>{ if(s)positions.set(i,s.points); });
  const uv=core.getDrawableVertexUvs.bind(core), index=core.getDrawableVertexIndices.bind(core);
  const nv=core.getDrawableVertexCount.bind(core), ni=core.getDrawableVertexIndexCount.bind(core);
  const alpha=core.getDrawableOpacity.bind(core);
  const changed=core.getDrawableDynamicFlagVertexPositionsDidChange.bind(core);
  core.getDrawableVertices=i=>positions.get(i)??raw(i);
  core.getDrawableVertexUvs=i=>surfaces[i]?.uvs??uv(i);
  core.getDrawableVertexIndices=i=>surfaces[i]?.indices??index(i);
  core.getDrawableVertexCount=i=>surfaces[i]?surfaces[i]!.points.length/2:nv(i);
  core.getDrawableVertexIndexCount=i=>surfaces[i]?.indices.length??ni(i);
  core.getDrawableOpacity=i=>surfaces[i]?.opacity??alpha(i);
  core.getDrawableDynamicFlagVertexPositionsDidChange=i=>positions.has(i)||changed(i);

  return (p:Pose)=>{
    const a=raw(l.iris), b=raw(r.iris);
    const ax=center(a,0),ay=center(a,1),bx=center(b,0),by=center(b,1);
    const angle=Math.atan2(by-ay,bx-ax)-base;
    const c=Math.cos(angle),s=Math.sin(angle),yaw=Math.max(-1,Math.min(1,(p.ParamAngleX||0)/30));
    const gazeX=Math.min(1,Math.max(-1,p.ParamEyeBallX||0));
    const gazeY=Math.min(1,Math.max(-1,p.ParamEyeBallY||0));
    const endpoint=yaw>0?1:0;
    const amount=Math.abs(yaw)*(.76+.24*Math.abs(yaw));
    for (const f of features) {
      const src=raw(f.i);
      if(f.pin) {
        const skin=positions.get(face)!;
        const dx=f.pin(skin,0)-f.pin(raw(face),0),dy=f.pin(skin,1)-f.pin(raw(face),1);
        for(let k=0;k<src.length;k+=2) {
          f.points[k]=src[k]+dx;
          f.points[k+1]=src[k+1]+dy;
        }
        continue;
      }
      for(let k=0;k<f.weights.length;k++){
        const w=f.weights[k];
        const dx=unitPx*(w[0]*(1-amount)+amount*w[endpoint+1]);
        const dy=unitPx*w[3]*amount;
        f.points[k*2]=src[k*2]+dx*c+dy*s;
        f.points[k*2+1]=src[k*2+1]+dx*s-dy*c;
      }
    }
    for (const eye of eyes) {
      const right=eye===r, side=right?1:-1;
      const open=unit(p[eye.open]??1);
      const smile=unit(p[eye.smile]||0);
      const visible=smoothStep((open-.025)/.19);
      const aperture=open+.48*open*(1-open);
      const width=turn?1+amount*(turn.width[endpoint][eye.i]-1):1;
      const dx=turn?unitPx*amount*(turn.eye[endpoint][eye.i]-side*79):0;
      const dy=turn?(eye.y-midY):0;
      const originX=(right?bx:ax)+dx*c+dy*s;
      const originY=(right?by:ay)+dx*s-dy*c;
      for (const {role,surface} of eye.layers) {
        const {rest,points}=surface;
        surface.opacity=role==='Closed'?1-visible:visible;
        for (let k=0;k<rest.length;k+=2) {
          let x=(rest[k]-eye.x)/span, y=(eye.y-rest[k+1])/span;
          if(role==='IrisFull') {
            // Gaze follows the local horizontal of the face. Never squash a pupil during a blink.
            x=x*(1+(width-1)*.62)+.052*gazeX*width*(1-.32*amount);
            y-=.028*gazeY+.005*smile;
          } else {
            y=role==='Closed'?y-.022*smile:lidHeight(x,y,aperture,smile);
            x*=width;
          }
          points[k]=originX+span*(x*c+y*s);
          points[k+1]=originY+span*(x*s-y*c);
        }
      }
    }
  };
}
