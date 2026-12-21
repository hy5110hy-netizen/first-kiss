// npm run rig:report. No textures, moc data, or original vertex buffers are written.
const fs = require('node:fs');
const cp = require('node:child_process');
const path = require('node:path');
const root = path.resolve(__dirname,'..');
process.chdir(root);
const revision = '3bbfb85f3db7610bd9a31458461a7e06c99d5e6a';

function readCore() {
  const src = fs.readFileSync('node_modules/live2dcubismcore/live2dcubismcore.min.js','utf8');
  return new Function('require','__dirname','module','exports',src+'; return Live2DCubismCore;')(require,root,{},{});
}
const core=readCore();
function openModel(data) {
  const moc=core.Moc.fromArrayBuffer(new Uint8Array(data).buffer);
  const model=core.Model.fromMoc(moc);
  model.update();
  return {moc,model};
}
const round = x => +x.toFixed(4);
function scan(m) {
  const {parameters:p,drawables:d,parts,canvasinfo:c}=m;
  const s=c.PixelsPerUnit;
  const ids=d.ids;
  const isHaru=ids.includes('D_PSD_35');
  const track=isHaru ? ['D_PSD_35','D_PSD_36','D_PSD_40','D_PSD_39','D_PSD_34','D_PSD_31','D_PSD_30']
                     : ['WhiteL','WhiteR','IrisFullL','IrisFullR','MouthInside','Face'];
  function sample(values) {
    for (let j=0;j<p.count;j++) p.values[j]=values[p.ids[j]]??p.defaultValues[j];
    m.update();
    return d.vertexPositions.map((buf,i)=>{
      let x=Infinity, y=Infinity, X=-Infinity, Y=-Infinity;
      for (let k=0;k<buf.length;k+=2) {
        x=Math.min(x,buf[k]); X=Math.max(X,buf[k]);
        y=Math.min(y,buf[k+1]); Y=Math.max(Y,buf[k+1]);
      }
      return {v:buf.slice(), x:(x+X)*s/2+c.CanvasOriginX,y:c.CanvasOriginY-(y+Y)*s/2,
        w:(X-x)*s,h:(Y-y)*s,a:d.opacities[i],order:d.drawOrders[i]};
    });
  }
  const rest=sample({});
  const L=rest[ids.indexOf(track[0])], R=rest[ids.indexOf(track[1])];
  const D=Math.hypot(R.x-L.x,R.y-L.y);
  const meshes=ids.map((id,i)=>{
    const r=rest[i];
    return {id,part:parts.ids[d.parentPartIndices[i]]??null,texture:d.textureIndices[i],
        vertices:d.vertexCounts[i],triangles:d.indexCounts[i]/3,drawOrder:r.order,
        masks:[...d.masks[i]].map(k=>ids[k]),opacity:round(r.a),
        centerAndSizePx:[r.x,r.y,r.w,r.h].map(round),affectedBy:[]};
  });
  const parameters={};
  p.ids.forEach((id,k)=>{
    const min=p.minimumValues[k],max=p.maximumValues[k],base=p.defaultValues[k];
    const samples=[...new Set([min,(min+base)/2,(max+base)/2,max])].filter(x=>x!==base);
    const changed=new Set();
    const at={};
    for (const v of samples) {
      const current=sample({[id]:v});
      const motion={};
      current.forEach((m,i)=>{
        const r=rest[i];
        if(m.order===r.order && Math.abs(m.a-r.a)<.0001 &&
           !m.v.some((x,j)=>Math.abs(x-r.v[j])*s>.01)) return;
        changed.add(ids[i]);
        if(track.includes(ids[i]))motion[ids[i]]=[
          (m.x-r.x)/D,(m.y-r.y)/D,m.w/r.w,m.h/r.h,m.a].map(round);
      });
      if(Object.keys(motion).length)at[round(v)]=motion;
    }
    for(const mesh of meshes)if(changed.has(mesh.id))mesh.affectedBy.push(id);
    parameters[id]={range:[min,base,max].map(round),responding:[...changed],at};
  });
  return {canvas:[c.CanvasWidth,c.CanvasHeight],eyeSpanPx:round(D),
    count:{drawables:d.count,parameters:p.count,parts:parts.count,
      vertices:d.vertexCounts.reduce((a,b)=>a+b,0),triangles:d.indexCounts.reduce((a,b)=>a+b,0)/3},
    parts:parts.ids,meshes,parameters};
}

function report(){
  const haru=cp.execFileSync('git',['show',revision+':src/assets/Haru.moc3']);
  const seorin=fs.readFileSync('public/models/Seorin/Seorin.moc3');
  const output={revision,
    method:'Rest pose, then min, midpoints to default, max. Unchanged bounds are omitted for static meshes. No physics or application overrides. Threshold 0.01px.',
    at:['center.dx / eyeSpan','center.dy / eyeSpan (+down)','width / restWidth','height / restHeight','opacity']};
  for(const [name,data] of Object.entries({Haru:haru,Seorin:seorin})){
    const {moc,model}=openModel(data);
    output[name]=scan(model);
    console.log(name,output[name].count);
    model.release(); moc._release();
  }
  fs.mkdirSync('docs',{recursive:true});
  fs.writeFileSync('docs/rig-measurements.json',JSON.stringify(output,null,2)+'\n');
}
if(require.main===module)setTimeout(report,200);
module.exports={openModel};
