import * as PIXI from 'pixi.js';
import { smoothStep } from './motion';
import { triangleAnchor } from './attachment';
import type { Portrait } from './portrait';

// A small, feathered detail follows a real triangle of the painted face. Only
// the bridge, tip and nostrils change shading. Eyes, hair and lips remain live.
const vertex = `
attribute vec2 aVertexPosition;
attribute vec2 aLocal;
uniform mat3 translationMatrix;
uniform mat3 projectionMatrix;
varying vec2 local;
void main(){
  local = aLocal;
  gl_Position = vec4((projectionMatrix * translationMatrix * vec3(aVertexPosition,1.0)).xy, 0., 1.);
}`;
const fragment = `
precision mediump float;
varying vec2 local;
uniform sampler2D art;
uniform vec4 crop;
uniform float weight;
uniform float direction;
void main(){
  vec2 p=local;
  p.x-=direction*.19*min(0.,p.y);
  vec2 d=abs(p)*vec2(1.0,p.y<0.0?1.0:1.32);
  float edge=smoothstep(0.60,1.,length(d));
  // Fade in the silhouette first, keeping the changing tip registered to
  // the highlight as a near nostril disappears behind it. Exclude the far
  // boundary of the painted cheek, even at half opacity.
  vec2 samplePoint=local;
  samplePoint.x+=direction*.225*(1.-weight)*exp(-6.*dot(local,local));
  float lateral=direction*samplePoint.x+.29*max(0.,samplePoint.y);
  edge=max(edge,smoothstep(.47,.61,lateral));
  vec2 uv=crop.xy+samplePoint*crop.zw;
  gl_FragColor=texture2D(art,uv)*((1.-edge)*weight);
}`;

export async function createAngleDetail(layer:PIXI.Container, config:NonNullable<Portrait['nose']>,
                                       rest:Float32Array, triangles:Uint16Array) {
  const at=triangleAnchor(rest,triangles,config.anchor[0],config.anchor[1]);
  const patches=await Promise.all([config.left,config.right].map(async(spec,i)=>{
    const texture=await PIXI.Texture.fromURL(spec.file);
    const [x,y]=spec.center;
    const [w,h]=config.radius;
    const geo=new PIXI.Geometry()
      .addAttribute('aVertexPosition',[-w,-h,w,-h,w,h,-w,h],2)
      .addAttribute('aLocal',[-1,-1,1,-1,1,1,-1,1],2)
      .addIndex([0,1,2,0,2,3]);
    const shader=PIXI.Shader.from(vertex,fragment,{
      art:texture,crop:[x/texture.width,y/texture.height,w/texture.width,h/texture.height],
      weight:0,direction:i?1:-1
    });
    const mesh=new PIXI.Mesh(geo,shader);
    mesh.visible=false;
    layer.addChild(mesh);
    return mesh;
  }));
  return (posed:Float32Array, angle:number, yaw:number, pitch:number)=>{
    const blend=smoothStep((Math.abs(yaw)-6)/11);
    patches.forEach((mesh,i)=>{
      mesh.visible=blend>0 && (yaw>0)===(i===1);
      if(!mesh.visible)return;
      mesh.shader.uniforms.weight=blend*layer.worldAlpha;
      mesh.position.set(at(posed,0),at(posed,1));
      mesh.rotation=angle;
      mesh.scale.set(.94,1-Math.abs(pitch)/300);
    });
  };
}
