import { columns, rows, createSurface } from './surface';
import { SimplePlane, RenderTexture, type Application, Container, Point, Rectangle, Sprite, Texture } from 'pixi.js';
import type { Character } from './character';
import { asset, type PaperRig } from './portrait';

const clamp = (x:number) => Math.max(0,Math.min(1,x));
async function picture(path:string) {
  const img=new Image();
  img.src=asset(path);
  await img.decode();
  return img;
}

// Bake the soft edges of a pair of expression cels just once, at load time.
// Only the eye sockets change. Turning never mirrors the hair, earrings or mole.
function eyes(sheet:HTMLImageElement, marks:number[], span:number, side:number) {
  const box=document.createElement('canvas');
  box.width=span*2;
  box.height=80;
  const ctx=box.getContext('2d')!;
  {
    ctx.save();
    ctx.translate(span*(.5+side),40);
    const i=side*2;
    ctx.drawImage(sheet,marks[i]-span/2,marks[i+1]-40,span,80,-span/2,-40,span,80);
    ctx.restore();
  }
  const matte=document.createElement('canvas');
  matte.width=box.width;matte.height=box.height;
  const brush=matte.getContext('2d')!;
  {
    brush.save();
    brush.translate(span*(.5+side),40);
    brush.scale(span*.5,35);
    const g=brush.createRadialGradient(0,0,.69,0,0,1);
    g.addColorStop(0,'white'); g.addColorStop(1,'transparent');
    brush.fillStyle=g;brush.fillRect(-1,-1.2,2,2.4);
    brush.restore();
  }
  ctx.globalCompositeOperation='destination-in';
  ctx.drawImage(matte,0,0);
  const layer=new Sprite(Texture.from(box));
  layer.anchor.set(.5);
  return layer;
}

// Render only the exposed sclera and move the two painted irises under fixed lids.
// Coordinates use an eye-local outward-to-inward axis and the camera's eye spacing.
function makeGaze(source:HTMLImageElement, r:PaperRig) {
  const layer=document.createElement('canvas');
  layer.width=r.span*4;layer.height=96;
  const ctx=layer.getContext('2d')!;
  const sprite=new Sprite(Texture.from(layer));
  sprite.anchor.set(.5);
  sprite.scale.set(.5); // 2x eye buffer, mapped to the atlas pixel grid.
  let previous='';
  function move(horizontal:number,vertical:number) {
    const dx=Math.round(Math.max(-1,Math.min(1,horizontal))*r.span*.112*2)/2;
    const dy=Math.round(Math.max(-1,Math.min(1,-vertical))*7)/2;
    sprite.alpha=clamp(Math.max(Math.abs(horizontal)*5,Math.abs(vertical)*3));
    if(!sprite.alpha || previous===dx+','+dy)return;
    previous=dx+','+dy;
    ctx.setTransform(2,0,0,2,layer.width/2,48);
    ctx.clearRect(-r.span,-24,2*r.span,48);
    for(const side of [0,1]){
      const sign=side?-1:1;
      const [ix,iy,w,up,down,rad]=r.irises[side];
      ctx.save();
      ctx.translate(ix-r.eye[0],iy-r.eye[1]);
      ctx.scale(sign,1);
      ctx.beginPath();
      ctx.moveTo(-w,-2);
      ctx.bezierCurveTo(-w*.4,-up*1.46,w*.58,-up*1.26,w,6);
      ctx.bezierCurveTo(w*.58,down*.71,-w*.51,down*1.66,-w,-2);
      ctx.closePath();ctx.clip();
      ctx.scale(sign,1);
      const fill=ctx.createLinearGradient(0,-up,0,down);
      fill.addColorStop(0,'#79494a');fill.addColorStop(.33,'#cda49f');
      fill.addColorStop(.68,'#ecd7d1');fill.addColorStop(1,'#b9847b');
      ctx.fillStyle=fill;ctx.fillRect(-w,-20,2*w,40);
      ctx.translate(dx,dy);
      ctx.beginPath();ctx.arc(0,0,rad,0,Math.PI*2);ctx.clip();
      ctx.drawImage(source,ix-rad,iy-rad,rad*2,rad*2,-rad,-rad,rad*2,rad*2);
      ctx.restore();
    }
    sprite.texture.update();
  }
  return {sprite,move};
}

function blush() {
  const c=document.createElement('canvas');
  c.width=c.height=128;
  const ctx=c.getContext('2d')!;
  const g=ctx.createRadialGradient(64,64,0,64,64,64);
  g.addColorStop(0,'#f24d62');g.addColorStop(1,'rgba(246,78,106,0)');
  ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
  return Texture.from(c);
}

export async function loadPaper(path:string, r:PaperRig, renderer:Application['renderer']):Promise<Character> {
  const [sheet,lips]=await Promise.all([picture(path),picture(r.mouth)]);
  if(sheet.width!==1254||sheet.height!==1254)throw Error('표정 시트 크기를 확인해 주세요.');
  const source=Texture.from(sheet).baseTexture;
  const view=new Container(), frame=new Container();
  const [ex,ey]=r.eye, h=r.span*400/158;
  const face={x:0,y:0,h};
  const jaw=r.front[1]-ey, center=r.front[0]-ex;
  const [nx,ny,scale]=r.neck;
  const body=new SimplePlane(new Texture(source,new Rectangle(665,621,589,633)),21,25);
  const torso=body.geometry.getBuffer('aVertexPosition');

  const skin=new Container();
  skin.position.set(ex,ey);
  const atlas=RenderTexture.create({width:627,height:627});
  const shell=new SimplePlane(atlas,columns,rows);
  const surface=createSurface(r);
  const buffer=shell.geometry.getBuffer('aVertexPosition');
  function positions(data:unknown) {
    if(!(data instanceof Float32Array))throw Error('Unsupported mesh buffer');
    return data;
  }
  const pos=positions(torso.data), output=positions(buffer.data);
  const rest=pos.slice();
  // Extend the neck behind the jaw without shifting the collar.
  const neckOffset=rest.map((v,i)=>i%2
    ? (r.neckOverlap ? 10*clamp((v-ny+621)/55) : 0)-(r.neckExtension??0)*clamp(1-v/40)
    : 0);
  const tracker=new Container();
  frame.addChild(shell,tracker);
  body.name='torso';
  body.pivot.set(nx-665,ny-621);
  body.scale.set(scale);
  view.addChild(body);
  const head=new Sprite(new Texture(source,new Rectangle(0,0,627,627)));
  head.name='head_front';
  head.position.set(-ex,-ey);
  skin.addChild(head);
  frame.name='head';
  frame.pivot.set(center,jaw-32);
  view.addChild(frame);
  const gaze=makeGaze(sheet,r);
  const closed=[0,1].map(i=>eyes(sheet,r.blinkEyes,r.span,i));
  skin.addChild(gaze.sprite,...closed);
  const glow=blush();
  const bridge=new Sprite(glow);
  bridge.anchor.set(.5);bridge.width=h*.55;bridge.height=h*.16;bridge.y=h*.116;
  skin.addChild(bridge);
  const cheeks=[-1,1].map(sign=>{
    const spot=new Sprite(glow);
    spot.anchor.set(.5); spot.width=h*.41;spot.height=h*.22;
    spot.position.set(sign*r.span*.62,h*.135);
    skin.addChild(spot);
    return spot;
  });

  // Keep the painted corners attached to the face, and open the inside
  // under the row of teeth. The game follows this same lip registration.
  const lip=new Point(r.front[2]-ex,r.front[3]-ey);
  const mouth=new Container();
  mouth.position.copyFrom(lip);
  mouth.name='mouth_open';
  const size=r.lipWidth/lips.width;
  mouth.scale.set(size);
  const lipCel=document.createElement('canvas');
  lipCel.width=lips.width;lipCel.height=lips.height;
  const paint=lipCel.getContext('2d')!;
  paint.drawImage(lips,0,0);
  paint.globalCompositeOperation='destination-in';
  paint.translate(lips.width*.5,lips.height*.455);
  paint.scale(lips.width*.48,lips.height*.48);
  const blend=paint.createRadialGradient(0,0,.49,0,0,1);
  blend.addColorStop(0,'white');blend.addColorStop(1,'transparent');
  paint.fillStyle=blend;paint.fillRect(-2,-2,4,4);
  const parted=new Sprite(Texture.from(lipCel));
  parted.anchor.set(.5,.455);
  const inside=document.createElement('canvas');
  inside.width=lips.width;inside.height=64;
  const ink=inside.getContext('2d')!;
  const shade=ink.createLinearGradient(0,8,0,61);
  shade.addColorStop(0,'#712d37');shade.addColorStop(.22,'#53252d');
  shade.addColorStop(.7,'#8d3c46');shade.addColorStop(1,'#ca676c');
  ink.fillStyle=shade;
  ink.scale(lips.width/200,1);
  ink.moveTo(36,6);
  ink.bezierCurveTo(84,14,116,14,164,6);
  ink.bezierCurveTo(126,71,74,71,36,6);
  ink.fill();
  const cavity=new Sprite(Texture.from(inside));
  cavity.anchor.set(.5,0);
  cavity.y=lips.height*.033;
  mouth.addChild(parted,cavity);
  skin.addChild(mouth);
  const contact=new Point(lip.x,lip.y);
  return {view,face,faceFrame:tracker,mouth:()=>frame.toGlobal(contact),
    apply(p,dt) {
      const breath=(p.ParamBreath??.5)-.5;
      const yaw=Math.max(-1,Math.min(1,p.ParamAngleX/30));
      const pitch=Math.max(-1,Math.min(1,p.ParamAngleY/30));
      const x=center+p.ParamBodyAngleX*.65;
      const y=jaw-53-breath*5;
      body.position.set(x,y+53-(r.neckOverlap??77));
      body.rotation=-p.ParamBodyAngleZ*.008;
      for(let i=0;i<rest.length;i+=2){
        const u=(rest[i]-nx+665)/150,v=rest[i+1]/633;
        const chest=Math.sin(Math.PI*clamp(v*1.6));
        const shoulder=Math.exp(-(((v-.17)*5)**2));
        pos[i]=rest[i]+(p.ParamBodyAngleX*.56+u*breath*3)*chest;
        pos[i+1]=rest[i+1]+neckOffset[i+1]+shoulder*(p.ParamBodyAngleX*.28*u-breath*5);
      }
      torso.update();
      frame.position.set(x,y+21-breath*2);
      frame.rotation=-p.ParamAngleZ*.009+yaw*.018;
      const closure=(n:number)=>clamp((.44-n)/.10);
      closed[0].alpha=closure(p.ParamEyeROpen??1);
      closed[1].alpha=closure(p.ParamEyeLOpen??1);
      gaze.sprite.visible=closed.some(item=>item.alpha<1);
      if(gaze.sprite.visible)gaze.move(p.ParamEyeBallX*.78+yaw*.22,p.ParamEyeBallY+pitch*.08);
      const heat=clamp(p.kissHeat||0);
      bridge.alpha=.18*heat;
      for(const c of cheeks){
        c.alpha=.23*clamp(p.ParamTere)+.31*heat;
        c.width=h*(.41+.13*heat);c.height=h*(.22+.05*heat);
      }
      const open=clamp(p.ParamMouthOpenY);
      mouth.alpha=.80*clamp(open*4.5);
      const gap=lips.height*.14*open;
      cavity.height=gap*1.28;
      cavity.visible=open>.1;
      renderer.render(skin,{renderTexture:atlas,clear:true});
      surface.update(p,dt);
      output.set(surface.vertices);
      buffer.update();
      const [mx,my,ox,oy]=surface.anchors;
      tracker.position.set(ox,oy);
      contact.set(mx,my+gap*size*.5);
    }
  };
}
