export function triangleAnchor(points:Float32Array, indices:Uint16Array, x:number,y:number) {
  for(let j=0;j<indices.length;j+=3){
    const a=indices[j]*2,b=indices[j+1]*2,c=indices[j+2]*2;
    const ax=points[a],ay=points[a+1];
    const bx=points[b]-ax,by=points[b+1]-ay,cx=points[c]-ax,cy=points[c+1]-ay;
    const den=bx*cy-by*cx;
    if(Math.abs(den)<1e-8)continue;
    const u=((x-ax)*cy-(y-ay)*cx)/den,v=((y-ay)*bx-(x-ax)*by)/den;
    if(u>=-1e-5&&v>=-1e-5&&u+v<=1.00001) {
      return (p:Float32Array,k:number)=>p[a+k]*(1-u-v)+p[b+k]*u+p[c+k]*v;
    }
  }
  throw Error('코의 기준점이 얼굴 메시 밖에 있습니다.');
}
