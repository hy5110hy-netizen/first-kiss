// node track.cjs model.moc3 landmarks.json pose.json  -> displacement of each landmark (px and eye spans)
const fs=require('fs');const {load}=require('./core.cjs');
const [moc,lmf,posef]=process.argv.slice(2);const m=load(moc);const D=m.drawables,P=m.parameters,c=m.canvasinfo;
const lm=JSON.parse(fs.readFileSync(lmf));const pose=JSON.parse(posef.trim().startsWith("{")?posef:fs.readFileSync(posef));
const set=o=>{for(let i=0;i<P.count;i++)P.values[i]=P.defaultValues[i];for(const k in o)P.values[P.ids.indexOf(k)]=o[k];m.update();
 return D.ids.map((id,i)=>{const v=D.vertexPositions[i],o=[];for(let k=0;k<v.length;k+=2)o.push([c.CanvasOriginX+v[k]*c.PixelsPerUnit,c.CanvasOriginY-v[k+1]*c.PixelsPerUnit]);return o;});};
const rest=set({}),def=set(pose);
function locate(id,p){const i=D.ids.indexOf(id),ix=D.indices[i],v=rest[i];let best=null;
 for(let t=0;t<ix.length;t+=3){const [a,b,q]=[v[ix[t]],v[ix[t+1]],v[ix[t+2]]];const d=(b[1]-q[1])*(a[0]-q[0])+(q[0]-b[0])*(a[1]-q[1]);if(Math.abs(d)<1e-9)continue;
  const l1=((b[1]-q[1])*(p[0]-q[0])+(q[0]-b[0])*(p[1]-q[1]))/d,l2=((q[1]-a[1])*(p[0]-q[0])+(a[0]-q[0])*(p[1]-q[1]))/d,l3=1-l1-l2;const mn=Math.min(l1,l2,l3);
  if(!best||mn>best.mn)best={mn,t,l:[l1,l2,l3]};}
 const w=def[i],t=best.t;return [0,1].map(k=>best.l[0]*w[ix[t]][k]+best.l[1]*w[ix[t+1]][k]+best.l[2]*w[ix[t+2]][k]);}
const E=Math.hypot(lm.eyes.R[0]-lm.eyes.L[0],lm.eyes.R[1]-lm.eyes.L[1]);
const pts={eyeL:['WhiteL',lm.eyes.L],eyeLout:['WhiteL',[lm.eyes.Lx[0]+3,lm.eyes.L[1]]],eyeLin:['WhiteL',[lm.eyes.Lx[1]-3,lm.eyes.L[1]]],eyeR:['WhiteR',lm.eyes.R],eyeRin:['WhiteR',[lm.eyes.Rx[0]+3,lm.eyes.R[1]]],eyeRout:['WhiteR',[lm.eyes.Rx[1]-3,lm.eyes.R[1]]],
 noseTip:['Face',lm.nose.tip],mouthC:['Face',lm.mouth.C],chin:['Face',lm.chin]};
lm.outline.L.forEach((p,k)=>pts['oL'+k]=['Face',[p[0]+4,p[1]]]);lm.outline.R.forEach((p,k)=>pts['oR'+k]=['Face',[p[0]-4,p[1]]]);
const res={};for(const k in pts){const [id,p]=pts[k];const q=locate(id,p);res[k]=[+(q[0]-p[0]).toFixed(1),+((q[0]-p[0])/E).toFixed(3),+((q[1]-p[1])/E).toFixed(3)];}
console.log(JSON.stringify({E:+E.toFixed(1),res}));
