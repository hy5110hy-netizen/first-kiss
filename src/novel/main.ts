import './style.css'
import {Sound} from '../audio'
import {voice} from '../voice'
import {act,gesture,look} from './stage'
import {icon} from './icons'
import {steps,chapters,endings,content,fits,fresh,collect,next,rewind,answer,locations,pics,type State,type Step} from './engine'
import cover from './art/cover.png'
import album from './art/album.png'
import places from './art/places.png'
import rooms from './art/rooms.png'

const $=(id:string)=>document.getElementById(id)!
const page=$('page'), game=$('game'), overlay=$('overlay')
// Large inline image strings can exceed browser CSS custom property limits.
for(const [id,src] of Object.entries({cover,album,places,rooms})){
  let url=src
  if(src.startsWith('data:')){
    const bytes=atob(src.slice(src.indexOf(',')+1))
    const raw=new Uint8Array(bytes.length)
    for(let i=0;i<raw.length;i++)raw[i]=bytes.charCodeAt(i)
    url=URL.createObjectURL(new Blob([raw],{type:'image/png'}))
  }
  document.body.style.setProperty('--'+id,'url('+url+')')
}
const pad=(n:number)=>String(n).padStart(2,'0')
const safe=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')
const button=(key:string,body:string,cls='',label='')=>`<button data-do="${key}" class="${cls}" ${label?'aria-label="'+label+'"':''}>${body}</button>`
const iconBtn=(key:string,id:string,label:string)=>button(key,icon(id),'circle',label)
const clean=(s:string)=>s.replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g,'').trim()
const key='firstkiss.seorin.30.v1'
const music=new Sound()
let st:State=fresh(),audio=true,speech=false,quick=false,reduce=false,storage=true
try{
  const save=JSON.parse(localStorage.getItem(key)||'null')
  if(save?.state&&Number.isInteger(save.state.pos)&&save.state.pos>=0&&save.state.pos<=steps.length){
    st=save.state; audio=save.audio;speech=save.speech;quick=save.quick;reduce=save.reduce
  }
}catch{storage=false}
function save(){
  try{localStorage.setItem(key,JSON.stringify({state:st,audio,speech,quick,reduce}));storage=true}
  catch{if(storage)notice('이 브라우저에서는 진행 상황을 저장할 수 없어요.');storage=false}
}
let toastTimer=0
function notice(t:string){
  $('toast').textContent=t
  $('toast').classList.add('show')
  clearTimeout(toastTimer);toastTimer=window.setTimeout(()=>$('toast').classList.remove('show'),2000)
}
if(speech)voice.setEnabled(true)
voice.init()
voice.muted=!speech
game.classList.toggle('reduce',reduce)
function sound(){
  try{if(audio)music.start();music.setMuted(!audio)}catch{audio=false}
}
let screen='home',draft=-1,epoch=0,timer=0,locked=false,prevScene=-1
let missed=false,returnPanel='',callStart=0,spoken='',spokenUntil=0
const current=()=>steps[st.pos]
const contact=()=>safe(st.values.contact||'서린')
function avatar(){return `<i class="avatar pic${st.values.profile==='0'?1:0}"></i>`}
function photo(n:number){
  return `<div role="img" aria-label="${pics[n]}" class="photo ${n<4?'pic'+n:n===4?'rainpic':'trainpic'}"></div>`
}
function particles(rain=false,snow=false){
  $('weather').className=rain?'rain':snow?'snow':'glow'
  $('weather').innerHTML=Array.from({length:rain?48:23},(_,i)=>`<i style="left:${i*23.735%101}%;top:${i*37.81%100}%;animation-delay:-${i*.373}s;--d:${(rain?.5:snow?6:4)*(1+(i%7)*.13)}s"></i>`).join('')
}
function bg(n:number){
  const key=String(n)
  if($('art').dataset.id===key)return
  $('art').dataset.id=key
  $('art').className=n<0?'jacket':'location loc'+n
  $('art').innerHTML=n<0?'':`<i style="background-image:var(--${n<4?'places':'rooms'});background-position:${n%2?'100%':'0'} ${n%4>=2?'100%':'0'}"></i>`
  particles(n===3,n===6)
}
function clear(){
  epoch++;locked=false;draft=-1
  clearInterval(timer);voice.stop();spoken='';spokenUntil=0
  game.classList.remove('holding')
  overlay.innerHTML='';returnPanel=''
}
function home(){
 clear();screen='home';prevScene=-1
 act(-1,false,0,0);bg(-1);music.setWeather('none')
 const s=current()
 page.className='home'
 page.innerHTML=`<div class="homeTop"><span class="brand">${icon('star')} SEORIN</span>${iconBtn('prefs','sliders','설정')}</div>
 <div class="intro">
 <div class="eyebrow">F I R S T　K I S S</div>
 <h1>첫 키스<sup>✦</sup></h1>
 <div class="subline">서린과의 30일</div>
 ${st.started?`<p class="saved">${s?pad(s.ep)+'화　'+s.title:'마지막 기록　'+endings[+st.values.end]}</p>`:'<p class="saved">“오늘 하루에서 한 장면만 남긴다면요?”</p>'}
 ${button('play',(st.started?s?'이어하기':'엔딩 다시 보기':'이야기 시작')+icon('next'),'primary')}
 <div class="links">${button('chapters',icon('book')+'이야기') + button('photos',icon('album')+'사진첩')+button('results',icon('heart')+'결말')}</div>
 </div>`
}
const channelNames={date:'데이트',chat:'메시지',video:'영상통화',call:'음성통화',radio:'심야 라디오'}
const channelIcons={date:'pin',chat:'bubble',video:'video',call:'phone',radio:'radio'}
function bar(s:Step){
  return `<header>${iconBtn('menu','menu','메뉴')}<div><small>DAY ${pad(s.day)}　·　${s.clock}</small><b>${s.channel==='date'?locations[s.place]:channelNames[s.channel]}</b></div>${iconBtn('sound',audio?'loud':'mute','배경음 전환')}</header>`
}
function incoming(s:Step){
 clear();screen='incoming'
 act(-1,false,0,0)
 const ringing=['call','video'].includes(s.channel)
 bg(ringing?-1:s.place)
 page.className='incoming'
 page.innerHTML=bar(s)+(ringing?
 `<div class="caller">${avatar()}<h2>${contact()}</h2><p>${missed?'부재중 전화 1통':channelNames[s.channel]+' 요청 중…'}</p></div>
 <div class="callActions">${missed?'':button('miss',icon('phone')+'<span>나중에</span>','decline')}${button('enter',icon(channelIcons[s.channel])+'<span>'+(missed?'다시 걸기':'받기')+'</span>','accept')}</div>`:
 `<div class="invite"><span class="eyebrow">EPISODE　${pad(s.ep)}</span><h2>${s.title}</h2>
 ${button('enter',icon(channelIcons[s.channel])+(s.channel==='radio'?'방송 듣기':s.channel==='chat'?'서린의 메시지 열기':'서린 만나기')+icon('next'),'primary')}</div>`)
 if(ringing&&!missed)music.phone()
}
function go(choice?:string){
 if(locked||screen!=='play')return
 const old=current()
 st=next(st,choice)
 missed=false
 save()
 if(current()&&current().scene!==old.scene){music.chime('soft');incoming(current())}
 else play()
}
function play(){
 clear();screen='play'
 const s=current()
 collect(st);save()
 if(!s){finish();return}
 const changed=prevScene!==s.scene
 prevScene=s.scene
 if(changed){callStart=Date.now();music.setWeather(s.place===3&&s.channel==='date'?'rain':'none')}
 const isDate=s.channel==='date'||s.channel==='video'
 const isChat=s.channel==='chat'
 const parts=content(s,st.values)
 const txt=parts.join(' ')
 const action=s.action
 const tone=s.script.startsWith('^photo')?3:/미안|늦어|못 해|두려|겁나|우는|걱정|무서|끝났/.test(txt)?-1:/좋아|설레|웃|부끄|어색|키스|긴장|보고 싶/.test(txt)?2:1
 const dialogue=!isChat&&!/^[~#!]/.test(txt)
 act(isDate?s.scene:-1,s.channel==='video',tone,dialogue?Math.min(5100,txt.length*100):0)
 if(isChat){bg(4);chat(s);return}
 bg(s.place)
 const isCall=['call','video'].includes(s.channel)
 page.className='scene '+s.channel+(s.place===3?' wet':'')
 const label=txt.startsWith('~')?'':s.channel==='radio'?'한 장면  ·  FM 91.7':contact()
 let body=bar(s)
 if(isCall){
   body+=`<div class="callInfo">${s.channel==='call'?avatar()+'<h2>'+contact()+'</h2>':''}<span class="duration" id="duration"></span></div>`
 }
 if(s.channel==='radio')body+='<div class="frequency"><small>●　ON AIR</small><strong>91.7</strong><span>밤 한 시, 한 장면</span></div>'
 if(s.channel==='call'||s.channel==='radio')body+=wave()
 if(txt[0]==='#')body+=`<div class="snapshot">${photo(+txt[1])}<p>${icon('check')} 사진첩에 저장했어요</p></div>`
 const gestureStep=action?.mode==='touch'
 if(gestureStep&&action.options[0]==='photo')body+='<div class="finder"><i></i><i></i><i></i><i></i><b>●　PORTRAIT</b></div>'
 if(s.place===3&&isDate)body+='<div id="canopy"></div>'
 if(gestureStep&&action.options[0]==='hand')body+='<div class="hands">'+icon('heart')+icon('heart')+'</div>'
 body+=`<div class="dialog">${label&&txt[0]!=='#'?'<div class="speaker">'+label+'</div>':''}
 <p class="line ${txt[0]==='~'?'aside':''}">${safe(txt.replace(/^(~|#\d )/,''))}</p>
 <div id="options">${controls(s)}</div></div>`
 page.innerHTML=body
 if(isCall){
   const count=()=>{const t=Math.floor((Date.now()-callStart)/1000);$('duration').textContent='●  '+pad(Math.floor(t/60))+':'+pad(t%60)}
   count();timer=window.setInterval(count,1000)
 }
 if(dialogue){
   spoken=txt;spokenUntil=Date.now()+txt.length*130+600
   if(speech)voice.speak(txt)
 }
 if(gestureStep)setupAction(action.options[0])
}
function wave(){return '<div class="wave">'+Array.from({length:29},(_,i)=>`<i style="height:${7+26*Math.abs(Math.sin(i*1.3))*Math.sin(i*.108)}px;animation-delay:-${.13*i}s"></i>`).join('')+'</div>'}
function controls(s:Step){
 const a=s.action
 if(!a||!fits(a.when,st.values)){
   const ns=steps[next(st).pos]
   const label=!ns?'마지막 장 넘기기':ns.scene===s.scene?'계속':s.channel==='call'||s.channel==='video'?'통화 마치기':s.channel==='chat'?'다음 장면으로':'다음 장면으로'
   return button('next',label+icon('next'),'advance')
 }
 if(a.mode==='write')return `<form><label for="custom">${a.options[0]}</label><div class="compose"><input id="custom" autocomplete="off" maxlength="${a.key==='contact'?12:48}" placeholder="${a.key==='contact'?'서린':'직접 입력…'}"><button class="send" aria-label="보내기">${icon('send')}</button></div>${button('example','예시 사용 · '+a.options[1],'example')}</form>`
 if(a.mode==='touch'){
   const k=a.options[0]
   if(k==='tune')return `<div class="dial"><b id="freq">88.0 MHz</b><input id="tuner" aria-label="라디오 주파수" type="range" min="880" max="954" step="1" value="880">${button('tune','91.7에 맞추기','choice')}</div>`
   const glyph:Record<string,string>={umbrella:'umbrella',kiss:'heart',hand:'heart',photo:'camera',look:'eye'}
   return button('act',icon(glyph[k])+(k==='photo'?'사진 찍기':'길게 누르기'),'hold')
 }
 return a.options.map((option,i)=>button('choice:'+i,safe(option)+icon('next'),'choice')).join('')+(s.channel==='chat'?'<div id="draft"></div>':'')
}
function messages(until:number){
 const lines:string[]=[]
 let scene=-1
 for(let i=0;i<=until;i++){
   const s=steps[i]
   if(!s||!fits(s.when,st.values))continue
   if(scene!==s.scene){
     scene=s.scene
     lines.push(`<div class="stamp">DAY ${pad(s.day)}　·　${s.clock}　${s.channel==='chat'?'':channelNames[s.channel]+' · '+s.title}</div>`)
   }
   if(s.channel!=='chat'||(i<st.pos&&steps[i+1]?.script.startsWith('!')&&steps[i+1].scene===s.scene&&steps[i+1].scene!==steps[st.pos].scene))continue
   for(const msg of content(s,st.values)){
     lines.push(`<div class="in">${avatar()}${msg[0]==='#'?button('pic:'+msg[1],photo(+msg[1]),'thumb'):`<span class="${msg[0]==='!'?'deleted':''}">${safe(msg.replace(/^!/,''))}</span>`}</div>`)
   }
   if(i<st.pos&&s.action)lines.push(`<div class="out"><small>읽음</small><span>${safe(answer(s.action,st.values))}</span></div>`)
 }
 return lines
}
function chat(s:Step){
 page.className='chat'
 let n=content(s,st.values).length
 // A burst of texts plays as a single conversation, up to the next reply.
 while(!s.action && steps[st.pos+1]?.scene===s.scene && !s.when){
   const following=next(st)
   if(steps[following.pos]?.scene!==s.scene)break
   st=following;s=current();collect(st)
   n+=content(s,st.values).length
 }
 save()
 const group=messages(st.pos)
 const lines=group.splice(-n)
 page.innerHTML=`<header>${iconBtn('menu','menu','메뉴')}${avatar()}<div class="name"><b>${contact()}</b><small>DAY ${pad(s.day)}　${s.clock}</small></div>${iconBtn('photos','album','사진첩')}${iconBtn('log','clock','대화 기록')}</header>
 <div class="thread" id="thread" aria-live="polite">${group.join('')}</div>
 <div id="options" class="replies"></div>`
 const thread=$('thread')
 const bottom=()=>{thread.scrollTop=thread.scrollHeight}
 const token=epoch
 let j=0
 function show(){
   if(epoch!==token)return
   $('typing')?.remove()
   if(j>0){
     if(lines[j-1].includes('class="deleted"'))thread.lastElementChild?.remove()
     thread.insertAdjacentHTML('beforeend',lines[j-1])
   }
   if(j===lines.length){
     $('options').innerHTML=controls(s);music.chime('soft')
     bottom()
     return
   }
   thread.insertAdjacentHTML('beforeend',`<div class="in" id="typing">${avatar()}<span><i></i><i></i><i></i></span></div>`)
   bottom();j++
   timer=window.setTimeout(show,quick?5:j===1?380:640)
 }
 thread.onclick=ev=>{
   if(!$('typing')||(ev.target as HTMLElement).closest('button'))return
   clearTimeout(timer);while($('typing')){show();clearTimeout(timer)}
 }
 show()
}
function draftChoice(which:number){
 draft=which
 if(current().channel!=='chat'){go(String(which));return}
 const val=current().action!.options[which]
 document.querySelectorAll('#options .choice').forEach((e,i)=>e.classList.toggle('selected',i===which))
 $('draft').innerHTML=`<div class="compose">${iconBtn('cancel','close','취소')}<div>${safe(val)}</div>${button('send',icon('send'),'send','보내기')}</div>`
 $('thread').scrollTop=$('thread').scrollHeight
}
function setupAction(kind:string){
 page.style.setProperty('--reach','0')
 const token=epoch
 const advance=()=>{if(epoch===token){locked=false;music.mix(0,0,.2,0);go('1')}}
 if(kind==='tune'){
   const input=$('tuner') as HTMLInputElement
   input.oninput=()=>{$('freq').textContent=(+input.value/10).toFixed(1)+' MHz'}
   input.onchange=()=>{if(Math.abs(+input.value-917)<=2)tune()}
   return
 }
 const control=page.querySelector<HTMLButtonElement>('.hold')!
 let active=false,amt=0,last=0,raf=0
 function animate(now:number){
   if(epoch!==token)return
   const dt=Math.min(now-last,60);last=now
   amt=Math.min(1,Math.max(0,amt+(active?1:-1.8)*dt/(kind==='kiss'?1700:1100)))
   control.style.setProperty('--amt',amt*100+'%')
   gesture(kind,amt)
   page.style.setProperty('--reach',String(amt))
   if(kind==='umbrella')$('canopy').style.transform='translateX('+amt*7+'%) rotate('+(amt*11-9)+'deg)'
   if(kind==='kiss')music.mix(.4+amt*.55,.3,.7,amt)
   if(amt>=1){
     locked=true;active=false;control.innerHTML=icon('heart')
     music.chime(kind==='kiss'?'kiss':'ok')
     if(kind==='kiss')music.smack(.48,.58)
     window.setTimeout(advance,kind==='kiss'?1150:520)
     return
   }
   if(amt>0||active)raf=requestAnimationFrame(animate)
 }
 function start(){
   if(locked||active)return
   if(kind==='photo'){
     locked=true;music.chime('ok')
     game.animate([{filter:'brightness(3.4)'},{filter:'brightness(1)'}],350)
     window.setTimeout(advance,320);return
   }
   last=performance.now();active=true;cancelAnimationFrame(raf)
   music.mix(.43,.2,.35,0);raf=requestAnimationFrame(animate)
 }
 function stop(){if(!locked){active=false;music.mix(0,0,.2,0)}}
 control.oncontextmenu=e=>e.preventDefault()
 control.onpointerdown=e=>{control.setPointerCapture(e.pointerId);start()}
 control.onpointerup=control.onpointercancel=control.onlostpointercapture=stop
 control.onkeydown=e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();start()}}
 control.onkeyup=stop
 control.onclick=e=>{if(e.detail===0)start();else if(!locked&&kind!=='photo')notice('버튼이 가득 찰 때까지 눌러 주세요')}
}
function tune(){
 if(locked)return
 locked=true;const t=epoch
 ;($('tuner') as HTMLInputElement).value='917';$('freq').textContent='91.7 MHz'
 music.chime('ok');setTimeout(()=>{if(t===epoch){locked=false;go('1')}},400)
}
function finish(){
 screen='finish';act(-1,false,0,0)
 const end=+st.values.end
 bg([2,7,0,5,3][end]);page.className='finish'
 const line=['서로 다른 강변에서, 우리는 매일 같은 시간에 걷는다.','내 지갑에 부산행 표가 한 장 더 생겼다.','한 해가 지나 서점 문이 열렸다. 먼저 웃은 건 서린이었다.','밤 아홉 시. 라디오 너머 오랜 친구의 인사를 듣는다.','비가 올 때마다, 손잡이 끝의 작은 매듭을 만진다.'][end]
 page.innerHTML=`<div><span class="eyebrow">ENDING　0${end+1}</span><h2>${endings[end]}</h2>
 <p>${line}</p><div class="post">“${safe(st.values.letter)}”<small>내가 남긴 문장　·　DAY 28</small></div>
 ${button('log',icon('bubble')+'우리의 대화 다시 읽기','primary')}
 <div class="links">${button('home','처음 화면')+button('chapters','다른 선택')+button('photos','사진첩')}</div></div>`
 music.chime('kiss')
}
const tile=(key:string,glyph:string,t:string,lead='')=>button(key,icon(glyph)+`<span>${t}</span><em>${lead}</em>`+icon('next'),'tile')
function panel(id:string){
 let title='',body='',large=false
 const s=current()
 const mode=(v:boolean)=>v?'켬':'끔'
 if(id==='menu'){
  title='서린과의 30일'
  body=`<p>${pad(s.ep)}화 · ${s.title}　${storage?'자동 저장됨':'저장 불가'}</p>`+tile('log','bubble','대화 기록')+tile('photos','album','사진첩',st.photos.length+' / 6')+tile('chapters','book','이야기')+tile('prefs','sliders','설정')+tile('home','home','처음 화면')
 }else if(id==='prefs'){
  title='설정'
  body=tile('audio','loud','배경음과 효과음',mode(audio))+tile('speech','phone','서린의 목소리',mode(speech))+tile('quick','bubble','메시지 바로 받기',mode(quick))+tile('reduce','star','배경 효과 줄이기',mode(reduce))+
   '<p>음성은 기기의 한국어 음성 합성을 사용합니다. 기기에 따라 음성이 지원되지 않을 수 있어요. 통화와 영상은 게임 안에서만 진행돼요.</p><p>'+(storage?'이 브라우저에 자동 저장됩니다.':'현재 저장을 사용할 수 없습니다.')+'</p>'
 }else if(id==='chapters'){
  title='이야기'
  body=chapters.map((c,i)=>button('replay:'+c.ep,`<small>${pad(c.ep)}</small><span>${steps.indexOf(c)<=st.pos?c.title:'아직 만나지 않은 날'}</span><em>DAY ${pad(c.day)}</em>${icon('next')}`,'tile')).join('')
 }else if(id.startsWith('replay:')){
  const ep=+id.split(':')[1];if(steps.indexOf(chapters[ep-1])>st.pos){notice('이야기를 더 진행하면 열려요');return}
  title=ep+'화부터 다시 시작할까요?'
  body='<p>이 화부터 진행한 대화와 선택이 바뀝니다. 모은 사진과 결말은 남아요.</p>'+button('restart:'+ep,'다시 시작','primary')
 }else if(id==='photos'){
  title='우리의 사진첩'
  body=`<div class="grid">${pics.map((t,i)=>st.photos.includes(i)?button('pic:'+i,photo(i)+'<span>'+t+'</span>'):'<div>'+icon('album')+'<span>빈 자리</span></div>').join('')}</div>`
 }else if(id.startsWith('pic:')){
   const n=+id.split(':')[1]
   title=pics[n];body=photo(n)
 }else if(id==='results'){
   title='다섯 개의 결말'
   body=endings.map((e,i)=>`<div class="tile">${icon(st.endings.includes(i)?'heart':'star')}<span>${st.endings.includes(i)?e:'아직 쓰지 않은 결말'}</span>0${i+1}</div>`).join('')
 }else if(id==='log'){
   large=true; title='대화 기록'
   const lines:string[]=[]
   for(let i=0;i<=Math.min(st.pos,steps.length-1);i++){
     const part=steps[i]
     if(!fits(part.when,st.values))continue
     if(steps[i-1]?.scene!==part.scene)lines.push(`<h4>DAY ${pad(part.day)} · ${part.title}</h4>`)
     for(const text of content(part,st.values)){
       if(text[0]==='#')lines.push(button('pic:'+text[1],photo(+text[1]),'thumb'))
       else lines.push(`<p class="${/^[~!]/.test(text)?'dim':''}">${safe(text.replace(/^[~!]/,''))}</p>`)
     }
     const a=part.action
     if(a&&fits(a.when,st.values)&&a.mode!=='touch'&&i<st.pos)lines.push(`<p class="mine">${safe(answer(a,st.values))}</p>`)
   }
   body=lines.join('')
 }
 if(!id.startsWith('pic:'))returnPanel=id
 overlay.innerHTML=`<div class="shade" data-do="dismiss"></div><section class="sheet ${large?'big':''}" role="dialog" aria-modal="true"><div class="sheetTop"><h3>${title}</h3>${iconBtn(id.startsWith('pic:')&&returnPanel?returnPanel:'dismiss','close','닫기')}</div><div class="sheetBody">${body}</div></section>`
 if(large){const sc=overlay.querySelector('.sheetBody')!;sc.scrollTop=sc.scrollHeight}
}
function dismiss(){overlay.innerHTML='';returnPanel=''}
function handle(id:string){
 if(id==='dismiss'){dismiss();return}
 if(id==='home'){home();return}
 if(id==='play'||id==='enter'){
   st.started=true;save();missed=false
   if(id==='play'&&['video','call'].includes(current()?.channel)&&current()?.scene!==steps[st.pos-1]?.scene){incoming(current());return}
   play();return
 }
 if(id==='miss'){missed=true;incoming(current());return}
 if(id==='sound'){
   audio=!audio;sound();save()
   const btn=page.querySelector('[data-do=sound]')!;btn.innerHTML=icon(audio?'loud':'mute');return
 }
 if(['audio','speech','quick','reduce'].includes(id)){
   if(id==='audio'){audio=!audio;sound();const b=page.querySelector('[data-do=sound]');if(b)b.innerHTML=icon(audio?'loud':'mute')}
   if(id==='quick')quick=!quick
   if(id==='reduce'){reduce=!reduce;game.classList.toggle('reduce',reduce)}
   if(id==='speech'){
     speech=!speech;voice.muted=!speech;voice.setEnabled(speech)
     if(speech)voice.speak(spoken&&Date.now()<spokenUntil?spoken:'안녕하세요. 서린이에요.')
   }
   save();panel('prefs');return
 }
 if(id.startsWith('restart:')){
   st=rewind(st,+id.split(':')[1]);prevScene=-1;missed=false;play();return
 }
 if(id==='next'){go();return}
 if(id==='tune'){tune();return}
 if(id==='act')return
 if(id.startsWith('choice:')){draftChoice(+id.split(':')[1]);return}
 if(id==='example'){
   const input=$('custom') as HTMLInputElement
   input.value=current().action!.options[1];input.focus();return
 }
 if(id==='cancel'){
  draft=-1;$('draft').innerHTML=''
  document.querySelector('.selected')?.classList.remove('selected');return
 }
 if(id==='send'){if(draft>=0)go(String(draft));return}
 panel(id)
}
game.addEventListener('click',ev=>{
 const target=ev.target as HTMLElement
 if(!music.started&&audio)sound()
 const btn=target.closest<HTMLElement>('[data-do]')
 if(btn){ev.preventDefault();if(!locked||overlay.contains(btn))handle(btn.dataset.do!);return}
 if(overlay.innerHTML||screen!=='play'||target.closest('button,form,input,header')||current().channel==='chat')return
 if(page.querySelector('.advance'))go()
})
game.addEventListener('pointermove',e=>{
 if(overlay.innerHTML)return
 const r=game.getBoundingClientRect();look((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height)
})
game.addEventListener('pointerdown',e=>{
 const r=game.getBoundingClientRect();look((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height)
})
game.addEventListener('submit',e=>{
 e.preventDefault()
 const input=$('custom') as HTMLInputElement
 const val=clean(input.value)
 if(!val){notice('한 문장을 쓰거나 예시를 선택해 주세요');return}
 input.blur();go(val)
})
document.addEventListener('keydown',ev=>{
 if(ev.key==='Escape'){if(overlay.innerHTML)dismiss();else if(screen==='play')panel('menu')}
 if(ev.key==='Enter'&&ev.target===document.body&&!overlay.innerHTML&&page.querySelector('.advance'))go()
})
document.addEventListener('visibilitychange',()=>{if(document.hidden)voice.stop()})
home()
