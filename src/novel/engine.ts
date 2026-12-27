import script from './script.txt?raw'
export type Channel = 'chat'|'date'|'call'|'video'|'radio'
export type Memory=Record<string,string>
export type State={pos:number, values:Memory, endings:number[], photos:number[], started:boolean}
export type Action={key:string, mode:'pick'|'write'|'touch', options:string[], when:string}
export type Step={ep:number,day:number,clock:string,channel:Channel,place:number,title:string,scene:number,when:string,script:string,action?:Action}
export const endings=['같은 시간','첫 기차','다시, 그 서점','첫 번째 청취자','노란 실']
export const locations=['독립서점','창가의 카페','한강 산책로','빗속의 골목','서린의 방','라디오 부스','겨울 거리','기차역']
export const pics=['딸기 하나를 남겨 두고','다리에 불이 켜질 때','헤드폰 너머','눈이 내리던 새벽','한 사람 몫의 우산','새벽 첫차']
export const fresh=():State=>({pos:0,values:{},photos:[],endings:[],started:false})
export const steps:Step[]=[]
let meta:Omit<Step,'script'|'when'>
let scene=-1
for(const input of script.trim().split(/\r?\n/)){
  let line=input.trim()
  if(!line)continue
  if(line.startsWith('%')){
    const [ep,day,clock,channel,place,...title]=line.slice(1).split(' ')
    meta={ep:+ep,day:+day,clock,channel:channel as Channel,place:+place,title:title.join(' '),scene:++scene}
    continue
  }
  let when=''
  if(line.startsWith('@')){
    const at=line.indexOf(' ')
    when=line.slice(1,at)
    line=line.slice(at+1)
  }
  if(line[0]==='?'||line[0]==='+'){
    const [key,...options]=line.slice(1).split('/')
    steps[steps.length-1].action={key,options,when,mode:line[0]==='?'?'pick':'write'}
  } else {
    let action:Action|undefined
    if(line[0]==='^'){
      const [key,label]=line.slice(1).split('/')
      action={key:key+meta!.scene,mode:'touch',options:[key],when:''}
      line='~'+label
    }
    steps.push({...meta!,when,script:line,action})
  }
}
export const chapters=steps.filter((s,i)=>s.ep!==steps[i-1]?.ep)
export function fits(cond:string,v:Memory){
  if(!cond)return true
  const [key,allow]=cond.split(':')
  return !!v[key]&&allow.includes(v[key])
}
export function content(s:Step,v:Memory){
  let t=s.script
  if(t.startsWith('=')){
    const [key,...variants]=t.slice(1).split('/')
    t=variants[Number(v[key])]
  }
  return t.split('|').map(part=>part.replace(/\{(\w+)\}/g,(_,key)=>v[key]??''))
}
export function answer(a:Action,v:Memory){
  return a.mode==='pick'?a.options[Number(v[a.key])]:v[a.key]
}
export function finale(v:Memory){
  if(v.promise==='2')return '4'
  if(v.promise==='1')return v.future==='2'||v.talk==='2'?'2':'3'
  return v.future==='0'||(v.future==='2'&&v.walk==='0')?'0':'1'
}
export function next(st:State,choice?:string){
  const values={...st.values}
  const a=steps[st.pos]?.action
  if(a&&fits(a.when,values)){
    if(choice===undefined||!choice.trim()||(a.mode==='pick'&&!a.options[Number(choice)]))throw Error('답장이 필요해요')
    values[a.key]=choice.trim()
    if(a.key==='promise')values.end=finale(values)
  }
  let pos=st.pos+1
  while(steps[pos]&&!fits(steps[pos].when,values))pos++
  return {...st,values,pos}
}
export function collect(st:State){
  const s=steps[st.pos]
  const n=Number(s?.script[1])
  if(s?.script.startsWith('#')&&!st.photos.includes(n))st.photos.push(n)
  if(!s&&!st.endings.includes(+st.values.end))st.endings.push(+st.values.end)
}
export function rewind(st:State,ep:number){
  const pos=steps.indexOf(chapters[ep-1])
  if(pos<0||pos>st.pos)throw Error('아직 열리지 않은 이야기')
  const values={...st.values}
  for(const step of steps.slice(pos))if(step.action)delete values[step.action.key]
  delete values.end
  return {...st,pos,values,started:true}
}
