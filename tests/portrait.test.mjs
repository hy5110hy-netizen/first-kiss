import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'vite';
import sdk from '../tools/rig-report.cjs';

const vite=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true},server:{ws:false,middlewareMode:true,hmr:false,watch:null},logLevel:'error'});
after(()=>vite.close());
const {selectPortrait,subject}=await vite.ssrLoadModule('/src/portrait.ts');
const {mapPose}=await vite.ssrLoadModule('/src/profileMotion.ts');
const {target,follow,playPose,restPose}=await vite.ssrLoadModule('/src/performance.ts');
const profile=selectPortrait('seorin');

test('Character profiles, model-relative assets and subject particle',()=>{
  assert.equal(subject('서린'),'서린이');
  assert.equal(subject('하루'),'하루가');
  assert.throws(()=>selectPortrait('missing'));
  assert.ok(readFileSync('public/'+profile.model).length>0);
  assert.equal(mapPose({id:'other',name:'하루',model:'model.json'},{ParamAngleX:16,ParamEyeBallX:.8},{}).ParamEyeBallX,.8);
  // Seorin's gaze follows the head turn, never past the keyform range
  const g=mapPose(profile,{ParamAngleX:30,ParamEyeBallX:0},{}).ParamEyeBallX;
  assert.ok(g>0.3 && g<=1);
  assert.equal(mapPose(profile,{ParamAngleX:30,ParamEyeBallX:1},{}).ParamEyeBallX,1);
  assert.ok(mapPose(profile,{ParamAngleX:-30},{}).ParamEyeBallX<-0.3);
});

test('Acting reference, blink and gaze lead at 30/60/120fps',()=>{
  let ref;
  for (const hz of [30,60,120]){
    const p={...restPose}, t={...restPose};
    target(t,'SHY',-1,0,0,.5,false,false);
    assert.deepEqual([t.ParamAngleX,t.ParamAngleY,t.ParamAngleZ,t.ParamEyeOpen],[-20,-14,9,.72]);
    target(t,'AWAY',1,0,0,.5,false,false);
    assert.deepEqual([t.ParamAngleX,t.ParamAngleY,t.ParamAngleZ],[30,-6,15]);
    for (let f=0;f<hz/10;f++)follow(p,t,1/hz,true,false);
    assert.ok(p.ParamEyeBallX>p.ParamAngleX/30);
    if (ref)for(const k in p)assert.ok(Math.abs(ref[k]-p[k])<1e-6,k);
    ref=p;
    for(const b of [.16,.08,0])assert.equal(playPose(p,0,0,b,0,{}).ParamEyeLOpen,b===.08?0:p.ParamEyeOpen);
  }
});

function area(v,ix,i){
  const a=ix[i]*2,b=ix[i+1]*2,c=ix[i+2]*2;
  return (v[b]-v[a])*(v[c+1]-v[a+1])-(v[c]-v[a])*(v[b+1]-v[a+1]);
}
const centre=v=>{let x=0;for(let i=0;i<v.length;i+=2)x+=v[i];return x/(v.length/2)};
// The head turn lives in the rig (Haru-referenced Head XY / Face Turn keyforms):
// nose and lips lead the eyes, the outline trails them, the back hair stays put.
test('Real moc3 head turn: Haru-like parallax and no folded triangles',async()=>{
  await new Promise(r=>setTimeout(r,150));
  const {model,moc}=sdk.openModel(readFileSync('public/models/Seorin/Seorin.moc3'));
  try {
    const d=model.drawables, p=model.parameters, ids=d.ids;
    const get=id=>d.vertexPositions[ids.indexOf(id)];
    const pose=(over)=>{const m=mapPose(profile,over,{});p.ids.forEach((id,i)=>p.values[i]=m[id]??p.defaultValues[i]);model.update();};
    pose({});
    const rest=ids.map(id=>get(id).slice());
    const x0=id=>centre(rest[ids.indexOf(id)]);
    const span=Math.abs(x0('WhiteR')-x0('WhiteL'));
    for(const dir of [1,-1]){
      pose({ParamAngleX:30*dir});
      const dx=id=>(centre(get(id))-x0(id))*dir/span;
      const eyes=(dx('WhiteL')+dx('WhiteR'))/2, lips=(dx('UpperLip')+dx('LowerLip'))/2;
      assert.ok(lips>dx('Face'),'lips lead the outline');
      assert.ok(eyes>dx('Face'),'eyes lead the outline');
      assert.ok(Math.abs(dx('BackHair'))<0.2,'back hair stays behind the turn');
    }
    const flipped={};
    for(const yaw of [-30,-15,0,15,30]) for(const pitch of [-30,0,30]) for(const open of [0,.5,1]){
      pose({ParamAngleX:yaw,ParamAngleY:pitch,ParamAngleZ:yaw/2,ParamEyeLOpen:open,ParamEyeROpen:open,ParamEyeBallX:yaw/30,ParamEyeBallY:pitch/30});
      for(let i=0;i<ids.length;i++){
        const v=d.vertexPositions[i],ix=d.indices[i];
        assert.ok(v.every(Number.isFinite));
        for(let j=0;j<ix.length;j+=3)if(area(v,ix,j)*area(rest[i],ix,j)<0)flipped[ids[i]]=(flipped[ids[i]]||0)+1;
      }
    }
    assert.deepEqual(flipped,{});
  } finally {model.release();moc._release()}
});
