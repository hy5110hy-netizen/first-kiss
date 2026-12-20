import type { Channels, Expression } from './performance';

type Scene = { her:Expression; side:number; blink:number; blinkT:number };
const steps:[Expression,number,number][]=[
  ['LOOK',1,1.8],['SHY',-1,1.7],['AWAY',-1,1.4],['LOOK',-1,2],
  ['SHY',1,1.8],['AWAY',1,1.4],['LOOK',1,1.8],['CLOSED',1,1.25],
];

// This view calls the same renderer as gameplay, but never starts the camera,
// enters a level, or writes scores. All controls are keyboard accessible.
export function createStudio(scene:Scene,name:string) {
  const dock=document.createElement('aside');
  const root=dock.attachShadow({mode:'open'});
  root.innerHTML=`<style>
  :host{position:fixed;z-index:9000;width:min(540px,94vw);bottom:max(16px,env(safe-area-inset-bottom));left:50%;
  transform:translate(-50%);color:#fff0e9;font:14px/1.5 "Malgun Gothic",sans-serif;pointer-events:auto}
  article{border:1px solid #ffccbe42;border-radius:23px;background:#211929e8;box-shadow:0 12px 50px #10081966;padding:15px 18px;backdrop-filter:blur(14px)}
  header,nav,label{display:flex;align-items:center;justify-content:space-between;gap:6px}
  header{margin-bottom:10px}header span{font-size:12px;color:#f5bfa4;margin-left:6px}
  nav{margin-top:10px}label{font-size:13px;margin:6px 0;color:#eddfdf}
  input{min-width:0;flex:1;accent-color:#ffc49f;cursor:pointer;touch-action:pan-y}
  output{width:39px;text-align:right;font-variant-numeric:tabular-nums}
  button,a{color:inherit;font:inherit;text-decoration:none;cursor:pointer}
  button{flex:1;white-space:nowrap;font-size:clamp(11px,2.8vw,14px);padding:8px 3px;border:0;border-radius:20px;background:#ffffff15}
  button[aria-pressed=true]{background:#ffd0b3;color:#241d27}
  a{font-size:12px;color:#dbc8d4}strong{font-size:16px}
  @media(max-height:600px){article{padding:10px}label,header,nav{margin:1px 0}}
  </style>
  <article><header><div><strong></strong><span>모션 미리보기</span></div><a>게임으로 ↗</a></header>
  <label>좌우 <input type="range" min="-30" max="30" value="0"><output>0°</output></label>
  <label>상하 <input type="range" min="-30" max="30" value="0"><output>0°</output></label>
  <nav><button>자동 재생</button><button>정면</button><button>눈 감기</button><button>미소</button><button>말하기</button></nav></article>`;
  const url=new URL(location.href);
  url.searchParams.delete('studio');
  if(document.getElementById('portrait-pack'))url.searchParams.set('game','1');
  root.querySelector('a')!.href=url.href;
  root.querySelector('strong')!.textContent=name;
  document.body.appendChild(dock);
  const [x,y]=Array.from(root.querySelectorAll('input'));
  const [u,v]=Array.from(root.querySelectorAll('output'));
  const buttons=Array.from(root.querySelectorAll('button'));
  const [auto,front,close,smile,talk]=buttons;
  let mode:HTMLButtonElement|null=auto,time=0,step=0;
  const select=(b:HTMLButtonElement|null)=>{
    mode=b;
    buttons.forEach(el=>el.setAttribute('aria-pressed',String(el===mode)));
    scene.her='LOOK';
    scene.side=1;
  };
  auto.onclick=()=>{step=0;time=0;select(auto)};
  front.onclick=()=>{x.value=y.value='0';select(front)};
  for(const b of [close,smile,talk])b.onclick=()=>select(mode===b?null:b);
  x.oninput=y.oninput=()=>{if(mode===auto||mode===front)select(null)};
  select(auto);
  return {
    update(dt:number){
      time+=dt;
      if(mode!==auto)return;
      if(time>=steps[step][2]) {time=0;step=(step+1)%steps.length}
      [scene.her,scene.side]=steps[step];
    },
    pose(t:Channels,p:Channels){
      if(mode===auto){
        x.value=String(Math.round(p.ParamAngleX));
        y.value=String(Math.round(p.ParamAngleY));
      }else{
        t.ParamAngleX=x.valueAsNumber;
        t.ParamAngleY=y.valueAsNumber;
        t.ParamEyeBallX=t.ParamAngleX/42;
        t.ParamEyeBallY=t.ParamAngleY/50;
        t.ParamBodyAngleZ=t.ParamAngleZ=t.roll=0;
        t.ParamEyeOpen=mode===close?0:1;
        t.ParamEyeSmile=mode===smile?.8:0;
        t.ParamMouthForm=mode===smile?1:0;
        t.speech=mode===talk?.34+.23*Math.sin(12*time)+.10*Math.sin(23*time):0;
      }
      u.value=x.value+'°';
      v.value=y.value+'°';
    }
  };
}
