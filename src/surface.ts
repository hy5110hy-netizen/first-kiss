import keys from './turnKeys.json';
import type { PaperRig } from './portrait';
import type { Pose } from './character';

const sat=(x:number)=>Math.min(1,Math.max(0,x));
const unit=(x:number)=>Math.max(-1,Math.min(1,x||0));
const smooth=(x:number)=>sat(x)**2*(3-2*sat(x));
const bell=(x:number,y:number)=>Math.exp(-x*x-y*y);
export const columns=69, rows=81;
export function createSurface(r:PaperRig) {
  const [ex,ey]=r.eye, span=r.span;
  const lx=(r.front[2]-ex)/span,ly=(r.front[3]-ey)/span;
  const chin=(r.front[1]-ey)/span;
  const factor=r.hairResponse;
  function bind(x:number,y:number) {
    // Rounded cranium, separate cheek plane, protruding nose bridge, lower jaw hinge.
    const u=x/span,v=y/span;
    const radius=Math.hypot(u/1.34,(v-.05)/1.68);
    const volume=1-smooth((radius-.37)/.95);
    const rim=1-smooth((radius-.76)/.74);
    const nose=bell((u-lx)/.23,(v-ly*.64)/.29);
    const lower=smooth((v-.18)/.66);
    const corner=(u-lx)*span/(r.lipWidth*.5);
    const smile=bell((Math.abs(corner)-.94)/.48,(v-ly)/.145);
    const jaw=smooth((v-ly+.04)/.29)*bell(u/.77,(v-ly-.22)/.66);
    const side=u>0?1:0;
    const [ix,iy]=r.irises[side];
    const a=(x+ex-ix)/span,b=(y+ey-iy)/span;
    const lid=bell(a/.235,b/.145);
    const brow=bell(a/.34,(b+.31)/.145);
    const strand=smooth((v+1.55)/3.75)*(1-smooth((1.18-Math.abs(u))/.33));
    return {x,y,u,v,volume,rim,nose,lower,smile,jaw,side,lid,brow,a,b,strand,corner};
  }
  const grid=Array.from({length:columns*rows},(_,i)=>bind(
    (i%columns)*627/(columns-1)-ex,Math.floor(i/columns)*627/(rows-1)-ey));
  const lip=bind(lx*span,ly*span), origin=bind(0,0);
  const vertices=new Float32Array(grid.length*2), anchors=new Float32Array(4);
  let swing=0, velocity=0, last=0;
  function update(p:Pose,dt:number) {
    const yaw=unit(p.ParamAngleX/30),pitch=unit(p.ParamAngleY/30);
    const roll=unit(p.ParamAngleZ/25);
    function key(name:keyof typeof keys[number],axis:number) {
      const i=yaw<0?3:5,j=pitch<0?1:7;
      const x=Math.abs(yaw),y=Math.abs(pitch);
      return span*(keys[i][name][axis]*x*(1-y)+keys[j][name][axis]*y*(1-x)+keys[i+j-4][name][axis]*x*y);
    }
    const hx=key('hair',0),hy=key('hair',1);
    const rx=key('edge',0)-hx,ry=key('edge',1)-hy;
    const dx=key('eyes',0)-hx-rx,dy=key('eyes',1)-hy-ry;
    const mx=key('lips',0)-hx-rx-dx,my=key('lips',1)-hy-ry-dy;
    // Damped pendulum with bounded substeps and rest angle relative to gravity.
    const drive=yaw*.42-roll*.7;
    velocity-=unit(drive-last)*.3;
    last=drive;
    for(let t=Math.min(.1,dt);t>0;t-=1/120){
      const step=Math.min(t,1/120);
      velocity+=((roll*.065-swing)*96-velocity*14)*step;
      swing+=velocity*step;
    }
    const open=sat(p.ParamMouthOpenY||0),form=unit(p.ParamMouthForm);
    const blink=[1-sat(p.ParamEyeROpen??1),1-sat(p.ParamEyeLOpen??1)];
    const brows=[unit(p.ParamBrowRY),unit(p.ParamBrowLY)];
    const tilt=[unit(p.ParamBrowRAngle),unit(p.ParamBrowLAngle)];
    const heat=sat(p.kissHeat||0);
    const squint=[sat(p.ParamEyeRSmile||0),sat(p.ParamEyeLSmile||0)];
    function project(q:ReturnType<typeof bind>,out:Float32Array,i:number) {
      const side=q.side;
      const eye=q.lid*((.033-q.b)*.52*blink[side]-.021*squint[side]);
      const brow=q.brow*(-.055*(brows[side]-.25)+q.a*(side?1:-1)*(.12*(tilt[side]-.2)+.24*heat)-.018*heat);
      const drag=q.strand*factor*Math.max(-.105,Math.min(.105,swing));
      // Weak-perspective projection. Nose leads the cheeks, ears and hair lag.
      const depth=q.volume*(dx+q.lower*mx)+q.rim*rx;
      const lift=q.volume*(dy+q.lower*my)+q.rim*ry;
      out[i]=q.x+hx+depth+span*(q.nose*.058*yaw-.026*q.u*yaw*yaw*q.rim
        +drag+q.smile*(.016*form-.026*heat)*Math.sign(q.corner));
      out[i+1]=q.y+hy+lift+span*(-q.nose*.034*pitch-.018*q.v*pitch*pitch*q.rim
        +brow+eye+q.jaw*.052*open-q.smile*.045*form-.12*Math.abs(drag));
    }
    for(let i=0;i<grid.length;i++)project(grid[i],vertices,2*i);
    project(lip,anchors,0);project(origin,anchors,2);
  }
  return {vertices,anchors,update,chin};
}
