import {test,after} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
const vite=await createServer({configFile:false,appType:'custom',optimizeDeps:{noDiscovery:true},server:{ws:false,middlewareMode:true,hmr:false,watch:null},logLevel:'error'})
after(()=>vite.close())
const {next,chapters,fresh,steps,content,fits,collect,rewind}=await vite.ssrLoadModule('/src/novel/engine.ts')
const touched=new Set()
function route(policy){
 let st=fresh()
 const log=[]
 while(st.pos<steps.length){
   const step=steps[st.pos]
   collect(st)
   touched.add(st.pos)
   assert.ok(fits(step.when,st.values))
   for(const match of step.script.matchAll(/\{(\w+)\}/g))assert.ok(st.values[match[1]],match[1])
   const parts=content(step,st.values)
   assert.ok(parts.every(Boolean))
   log.push(...parts)
   const a=step.action
   const reply=a?.mode==='pick'?String(policy[a.key]??0):a?.mode==='write'?a.options[1]:'yes'
   st=next(JSON.parse(JSON.stringify(st)),reply)
 }
 collect(st)
 assert.equal(st.photos.length,6)
 assert.equal(st.endings.length,1)
 return {st,log}
}
test('Ten episodes, five reachable conclusions, both ways of sharing and physical contact',()=>{
 assert.equal(chapters.length,10)
 for(const [i,policy] of [{},{future:1,kiss:1,bye:1},{promise:1,future:2},{promise:1},{promise:2,allow:1}].entries()){
  const {st,log}=route(policy)
  assert.deepEqual(st.endings,[i])
  assert.ok(log.includes('“'+st.values.memory+'”'))
  assert.equal(log.some(t=>t.startsWith('오늘은 허락을')),policy.allow!==1)
 }
 assert.deepEqual(steps.map((_,i)=>i).filter(i=>!touched.has(i)),[])
})
test('All choice indexes resolve and replay only clears later state',()=>{
 for(const {action:a} of steps)if(a?.mode==='pick')for(let option=0;option<a.options.length;option++)route({[a.key]:option})
 const {st}=route({promise:1})
 const again=rewind(st,9)
 assert.equal(again.values.memory,st.values.memory)
 assert.equal(again.values.promise,undefined)
 assert.equal(again.values.end,undefined)
 assert.deepEqual(again.photos,st.photos)
 assert.deepEqual(again.endings,st.endings)
 assert.throws(()=>rewind(fresh(),10))
})