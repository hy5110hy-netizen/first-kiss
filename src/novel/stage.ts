import {Application} from 'pixi.js'
import {loadPaper} from '../paper'
import type {PaperRig} from '../portrait'
import seorin from '../characters/seorin.json'
import sheet from '../../public/cast/seorin/atlas.png?inline'
import lips from '../../public/cast/seorin/mouth.png?inline'
import {voice} from '../voice'

const el=document.getElementById('figure')!
let enabled=false, video=false, mood=0, talking=0, action='', amount=0, scene=-1
let x=0,y=0,until=0
let init:Promise<void>|undefined
export function act(id:number,call:boolean,tone:number,speech:number){
  enabled=id>=0
  el.hidden=!enabled
  action='';amount=0;video=call;mood=tone
  talking=speech?performance.now()+speech:0
  if(enabled){
    if(scene!==id){scene=id;x=0;y=0;until=0;el.animate([{opacity:0},{opacity:1}],450)}
    init??=setup().catch(()=>{
      // WebGL may be disabled on an older phone. The story is still playable.
      el.className='still'
      const sprite=new Image();sprite.src=sheet
      const body=new Image();body.src=sheet
      el.replaceChildren(body,sprite)
    })
  }
}
export function gesture(name:string,value:number){action=name;amount=value}
export function look(px:number,py:number){
  if(!enabled)return
  x=Math.max(-1,Math.min(1,px*2-1));y=1-py*2
  until=performance.now()+1250
}
async function setup(){
  const app=new Application({width:400,height:800,backgroundAlpha:0,antialias:true,
    autoStart:false,autoDensity:true,resolution:Math.min(devicePixelRatio,1.6)})
  const model=await loadPaper(sheet,{...seorin.rig,mouth:lips} as unknown as PaperRig,app.renderer)
  app.stage.addChild(model.view)
  el.replaceChildren(app.view as HTMLCanvasElement)
  let blink=1.5,last=0,t=0,yaw=0,up=0,roll=0,smile=0,near=0,offset=0,lip=0
  const resize=()=>{if(el.clientWidth&&el.clientHeight)app.renderer.resize(el.clientWidth,el.clientHeight)}
  new ResizeObserver(resize).observe(el)
  resize()
  function frame(now:number){
    requestAnimationFrame(frame)
    if(!enabled||document.hidden||now-last<30)return
    const dt=Math.min(.05,(now-last)/1000)
    last=now;t+=dt
    const ease=(v:number,b:number,f=5)=>v+(b-v)*(1-Math.exp(-dt*f))
    const w=app.screen.width,h=app.screen.height
    if(t>blink+.18)blink=t+2.2+Math.random()*3.3
    const k=action==='kiss'?amount:0, held=action==='hand'?amount:0
    const target=now<until&&action!=='look'&&!k
    const gx=target?x:action==='look'?0:Math.sin(t*1.33)*.11
    const gy=target?y:Math.sin(t*.85)*.06
    const shy=mood>=2?1:0, sad=mood<0?1:0
    yaw=ease(yaw,Math.sin(.84*t)*3+gx*14+shy*5-4*k)
    up=ease(up,gy*8+Math.sin(1.6*t)-sad*6+4*k)
    roll=ease(roll,Math.cos(.8*t)*2+mood*2+12*k+held*4)
    near=ease(near,video?.18:k*.75+held*.12+(action==='look'?.1*amount:0)+.035*shy,6)
    offset=ease(offset,action==='umbrella'?amount:0)
    const eye=(1-Math.min(1,Math.max(0,(k-.36)*2.9)))*Math.min(1,Math.abs(t-blink)/.088)*(1-.11*sad-.07*shy)
    smile=ease(smile,mood<0?-.52:mood===3?.57+.42*Math.sin(3*t):.15+mood*.33)
    const talk=now<talking?Math.max(0,.27+.19*Math.sin(t*21)+.13*Math.cos(t*31)):0
    lip=ease(lip,Math.max(talk,voice.mouthOpen(),.035)+k*.16,16)
    const scale=Math.min(w/730,h/1230)*(1+near+.004*Math.sin(t*2))
    model.view.scale.set(scale)
    model.view.position.set(w*(.5-.06*offset)+Math.sin(t*.76)*2,Math.max(h*.306,scale*292+15)+Math.sin(t*1.44)*2)
    model.apply({ParamAngleX:yaw,ParamAngleY:up,ParamAngleZ:roll,
      ParamBodyAngleX:Math.sin(.67*t)*3+yaw*.27,ParamBodyAngleZ:roll*.32,
      ParamEyeBallX:gx*.72,ParamEyeBallY:gy*.62,ParamEyeLOpen:eye,ParamEyeROpen:eye,
      ParamEyeLSmile:Math.max(0,smile),ParamEyeRSmile:Math.max(0,smile),
      ParamBrowLY:.24+.2*sad,ParamBrowRY:.26+.2*sad,ParamBrowLAngle:.23+sad*.6,ParamBrowRAngle:.23+sad*.6,
      ParamTere:.22+shy*.6+held*.36+k*.35,ParamMouthForm:smile*(1-k)-k*.64,ParamMouthOpenY:lip,
      ParamBreath:.5+.43*Math.sin(t*1.7),kissHeat:k*.62},dt)
    app.render()
  }
  requestAnimationFrame(frame)
}
