import type { Cubism4InternalModel } from 'pixi-live2d-display/cubism4';
import * as PIXI from 'pixi.js';
import type { Character, Pose } from './character';
import {review, type Portrait } from './portrait';
import { attachPortraitMesh } from './portraitMesh';
import { createAngleDetail } from './angleDetail';
import { mapPose } from './profileMotion';

export async function loadCubism(profile: Portrait): Promise<Character> {
  (window as any).PIXI = PIXI;
  const { Live2DModel } = await import('pixi-live2d-display/cubism4');
  const settings = review?.settings ?? await fetch(profile.model).then(response => {
    if (!response.ok) throw Error(profile.model+' — '+response.status);
    return response.json();
  });
  settings.url = profile.model;
  if (profile.textures) {
    if (profile.textures.length !== settings.FileReferences.Textures.length) throw Error('텍스처 장수를 확인하세요.');
    settings.FileReferences.Textures = profile.textures;
  }
  // The game, physics and attachment points must sample one and the same frame.
  const model = await Live2DModel.from(settings, { autoInteract: false, autoUpdate: false });
  const internal = model.internalModel as Cubism4InternalModel;
  const core = internal.coreModel;
  core.update();
  const ids = internal.getDrawableIDs();
  const index = (key:string)=>ids.indexOf(key);
  const bounds = (i:number) => internal.getDrawableBounds(i,new PIXI.Rectangle());
  const {whites,lips} = profile.anchors ?? { whites:['WhiteL','WhiteR'], lips:['UpperLip','LowerLip'] };
  const eyes=whites.map(index), mouth=lips.map(index);
  const eyePair=eyes.every(i=>i>=0), lipPair=mouth.every(i=>i>=0);
  const head=internal.hitAreas.Head?.index ?? index('Face');
  if (!eyePair && head<0) throw Error('눈 파츠 또는 Head 히트 영역이 필요합니다.');
  const rect=bounds(head>=0?head:eyes[0]);
  let face={x:rect.x+rect.width/2,y:rect.y+rect.height*.52,h:rect.height};
  function eyeCenters() {
    const [a,b]=eyes.map(bounds);
    const x=a.x+a.width/2, y=a.y+a.height/2;
    const dx=b.x+b.width/2-x,dy=b.y+b.height/2-y;
    return { x:x+dx/2, y:y+dy/2, h:Math.hypot(dx,dy)*400/158, angle:Math.atan2(dy,dx) };
  }
  const bind=eyePair?eyeCenters():null;
  if(bind) face={x:bind.x,y:bind.y,h:bind.h};
  if (!(face.h>0)) throw Error('얼굴 기준점의 간격을 확인하세요.');
  const lip = new PIXI.Point(face.x,face.y+face.h*.328);
  const faceFrame=new PIXI.Container();
  faceFrame.pivot.set(face.x,face.y);
  faceFrame.position.set(face.x,face.y);
  model.addChild(faceFrame);
  const attach=()=>{
    if(lipPair) {
      const [a,b]=mouth.map(bounds);
      lip.set((Math.min(a.x,b.x)+Math.max(a.x+a.width,b.x+b.width))/2,
              (Math.min(a.y,b.y)+Math.max(a.y+a.height,b.y+b.height))/2);
    }
    if(bind) {
      const current=eyeCenters();
      faceFrame.position.set(current.x,current.y);
      faceFrame.rotation=current.angle-bind.angle;
      faceFrame.scale.set(current.h/bind.h);
    }
  };
  const faceMesh=index('Face');
  const detail=profile.nose?await createAngleDetail(model,profile.nose,
    internal.getDrawableVertices(faceMesh), core.getDrawableVertexIndices(faceMesh)):undefined;
  const project=profile.eyes?attachPortraitMesh(core,ids,profile.eyes,profile.turn):undefined;
  internal.eyeBlink=undefined;
  Object.assign(internal,{breath:undefined});
  const registered=new Set(core.getModel().parameters.ids);
  const mapped:Record<string,number>={};
  internal.on('afterMotionUpdate',()=>{
    for (const id in mapped) {
      const alias=profile.aliases?.[id]??id;
      if(registered.has(alias))core.setParameterValueById(alias,mapped[id]);
    }
  });
  // Hair receives the entire performance yaw. The calibrated head replaces
  // the baked yaw after physics, without applying two separate rotations.
  if(profile.turn && project)internal.on('beforeModelUpdate',()=>core.setParameterValueById('ParamAngleX',0));
  let elapsed=0;
  attach();
  return {view:model, faceFrame, face, mouth:()=>model.toGlobal(lip),
    apply(p:Pose,dt:number) {
      mapPose(profile,p,mapped);
      const ms=Math.max(0,Math.min(.1,dt))*1000;
      elapsed+=ms;
      internal.update(ms,elapsed);
      project?.(p);
      attach();
      if(detail) detail(internal.getDrawableVertices(faceMesh),faceFrame.rotation,p.ParamAngleX,p.ParamAngleY);
    }
  };
}
