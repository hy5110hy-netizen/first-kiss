import type { Turn } from './portrait';
import { smoothStep } from './motion';

// Interpolate each horizontal cross section with monotone cubic tangents
// so the far cheek cannot fold back over the near cheek.
function section(x:number, u:number[], v:number[]) {
  if(x<=u[0])return v[0]+x-u[0];
  let k=1;
  while(k<u.length && u[k]<x)k++;
  if(k===u.length)return v[k-1]+x-u[k-1];
  const slope=(i:number)=>(v[i+1]-v[i])/(u[i+1]-u[i]);
  const tangent=(i:number)=>{
    if(i===0 || i===u.length-1)return 1;
    const a=slope(i-1), b=slope(i);
    return 2*a*b/(a+b);
  };
  const h=u[k]-u[k-1], t=(x-u[k-1])/h;
  return v[k-1]+smoothStep(t)*(v[k]-v[k-1])
        + h*t*(1-t)*((1-t)*tangent(k-1)-t*tangent(k));
}
export function bindTurn(t:Turn){
  if(t.rows.length<2 || t.rows.some(([y,l,r],i)=>
     (i && y<=t.rows[i-1][0]) || [t.x,l,r].some(v=>
       v.length!==t.x.length || v.some((x,k)=>!Number.isFinite(x) || (k && x<=v[k-1])))))
    throw Error('회전 기준 좌표를 가로와 세로 순으로 정렬하세요.');
  return (x:number,y:number)=>{
    let j=1;
    while(j<t.rows.length-1 && t.rows[j][0]<y)j++;
    const a=t.rows[j-1],b=t.rows[j];
    const f=smoothStep((y-a[0])/(b[0]-a[0]));
    const at=(side:1|2)=>section(x,t.x,a[side])*(1-f)+section(x,t.x,b[side])*f;
    const chin=-t.chinOffset*smoothStep((y-130)/106)*(1-smoothStep((Math.abs(x)-25)/105));
    return [chin,at(1)-x,at(2)-x] as const;
  };
}
