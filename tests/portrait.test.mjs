import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'vite';
import sdk from '../tools/rig-report.cjs';

const vite=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true},server:{ws:false,middlewareMode:true,hmr:false,watch:null},logLevel:'error'});
after(()=>vite.close());
const {selectPortrait,subject}=await vite.ssrLoadModule('/src/portrait.ts');
const {attachPortraitMesh}=await vite.ssrLoadModule('/src/portraitMesh.ts');
const {bindTurn}=await vite.ssrLoadModule('/src/turn.ts');
const {mapPose}=await vite.ssrLoadModule('/src/profileMotion.ts');
const {target,follow,playPose,restPose}=await vite.ssrLoadModule('/src/performance.ts');
const profile=selectPortrait('seorin');

test('Character profiles, model-relative assets and subject particle',()=>{
  assert.equal(subject('서린'),'서린이');
  assert.equal(subject('하루'),'하루가');
  assert.throws(()=>selectPortrait('missing'));
  for(const side of ['left','right']){
    const data=readFileSync('public/'+profile.nose[side].file);
    assert.deepEqual([data.readUInt32BE(16),data.readUInt32BE(20)],[1024,1536]);
  }
  assert.equal(mapPose({id:'other',name:'하루',model:'model.json'},{ParamAngleX:16,ParamEyeBallX:.8},{}).ParamEyeBallX,.8);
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

test('Both cheeks remain ordered over the entire calibrated turn',()=>{
  const curve=bindTurn(profile.turn);
  for (let y=-360;y<320;y+=4) {
    const last=[-Infinity,-Infinity,-Infinity];
    for(let x=-360;x<360;x+=2)curve(x,y).forEach((dx,k)=>{
      assert.ok(last[k]<x+dx,'folded section');
      last[k]=x+dx;
    });
  }
});

function area(v,ix,i){
  const a=ix[i]*2,b=ix[i+1]*2,c=ix[i+2]*2;
  return (v[b]-v[a])*(v[c+1]-v[a+1])-(v[c]-v[a])*(v[b+1]-v[a+1]);
}
test('Real moc3, projected masks and lid triangles over combined poses',async()=>{
  await new Promise(r=>setTimeout(r,150));
  const {model,moc}=sdk.openModel(readFileSync('public/models/Seorin/Seorin.moc3'));
  try {
    const d=model.drawables, p=model.parameters, ids=d.ids;
    const core={
      getDrawableVertices:i=>d.vertexPositions[i],getDrawableVertexIndices:i=>d.indices[i],
      getDrawableVertexUvs:i=>d.vertexUvs[i],getDrawableOpacity:i=>d.opacities[i],
      getDrawableVertexCount:i=>d.vertexCounts[i],getDrawableVertexIndexCount:i=>d.indexCounts[i],
      getDrawableDynamicFlagVertexPositionsDidChange:()=>true
    };
    const apply=attachPortraitMesh(core,ids,profile.eyes,profile.turn);
    const get=id=>core.getDrawableVertices(ids.indexOf(id));
    apply({});
    const rest=ids.map(id=>get(id).slice());
    assert.equal(get('EyeR').length,510);
    assert.equal(get('WhiteL').length,198);
    const flipped={};
    for(const yaw of [-30,-20,-10,0,10,20,30]) for(const pitch of [-20,0,20]) {
      for(const open of [0,.12,.45,.72,1]){
        const pose={ParamAngleX:yaw,ParamAngleY:pitch,ParamAngleZ:yaw/2,ParamEyeROpen:open,
          ParamEyeLOpen:open,ParamEyeBallX:yaw/30,ParamEyeBallY:pitch/20,ParamEyeLSmile:.3,ParamEyeRSmile:.3};
        const mapped=mapPose(profile,pose,{});
        mapped.ParamAngleX=0;
        p.ids.forEach((id,i)=>p.values[i]=mapped[id]??p.defaultValues[i]);
        model.update();
        apply(pose);
        assert.ok(get('IrisFullL')[0]<get('IrisFullR')[0]);
        for(let i=0;i<ids.length;i++){
          const v=get(ids[i]),ix=core.getDrawableVertexIndices(i);
          assert.equal(v.length,core.getDrawableVertexCount(i)*2);
          assert.ok(v.every(Number.isFinite));
          for(let j=0;j<ix.length;j+=3){
            if(area(v,ix,j)*area(rest[i],ix,j)<=0){
              flipped[ids[i]]=(flipped[ids[i]]||0)+1;
            }
          }
        }
      }
    }
    assert.deepEqual(flipped,{});
  } finally {model.release();moc._release()}
});
