import {test,after} from 'node:test';
import {createServer} from 'vite';
import assert from 'node:assert/strict';
const vite=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true},server:{ws:false,middlewareMode:true,hmr:false,watch:null},logLevel:'error'});
after(()=>vite.close());
const {createSurface,columns,rows}=await vite.ssrLoadModule('/src/surface.ts');
const {lineup}=await vite.ssrLoadModule('/src/portrait.ts');
for(const {id,rig} of lineup.filter(p=>p.rig))test(id+' projected cheeks, eyelids, jaw and hair never invert',()=>{
 const s=createSurface(rig),v=s.vertices;
 let min=Infinity;
 for(const angle of [-30,0,30])for(const tilt of [-30,0,30])for(const eye of [0,.5,1])for(const form of [-1,1])for(const kissHeat of [0,1]){
   s.update({kissHeat,ParamBrowLAngle:1,ParamBrowRAngle:1,ParamAngleX:angle,ParamAngleY:tilt,ParamAngleZ:angle*.6,ParamMouthOpenY:1-eye,
     ParamEyeLOpen:eye,ParamEyeROpen:1-eye,ParamEyeLSmile:eye,ParamEyeRSmile:1-eye,
     ParamBrowLY:form,ParamBrowRY:-form,ParamMouthForm:form},1/30);
   assert.ok(s.anchors.every(Number.isFinite));
   const area=(i,j,k)=>(v[j]-v[i])*(v[k+1]-v[i+1])-(v[j+1]-v[i+1])*(v[k]-v[i]);
   for(let y=0;y<rows-1;y++)for(let x=0;x<columns-1;x++){
     const i=(y*columns+x)*2,j=i+2*columns;
     min=Math.min(min,area(i,i+2,j),area(j+2,j,i+2));
   }
 }
 assert.ok(min>2,'minimum signed double area '+min);
});
