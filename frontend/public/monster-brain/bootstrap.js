import {agentsRegistry} from './agents/registry.js'
import {AgentRunner} from './agents/runner.js'
import {Bus2} from './bus2.js'

class Mem{constructor(){this.d={}} snapshot(){return{ts:Date.now(),data:this.d}} get(k){return this.d[k]} set(k,v){this.d[k]=v;Bus2.emit('mem',{k,v})} delete(k){delete this.d[k];Bus2.emit('mem',{k,deleted:true})}}
class Log{constructor(){this.l=[]} add(s,m,d){const e={s,m,d,ts:Date.now(),id:Date.now()+Math.random()};this.l.push(e);Bus2.emit('log',e);return e} list(){return this.l} clear(){this.l=[];Bus2.emit('log',{cleared:true})}}
class Task{constructor(){this.t=[]} enqueue(t){const e={...t,status:'pending',id:Date.now()+Math.random(),createdAt:Date.now()};this.t.push(e);Bus2.emit('task',e);return e} list(){return this.t} complete(id){const t=this.t.find(x=>x.id==id);if(t){t.status='done';t.completedAt=Date.now();Bus2.emit('task',t)}} remove(id){this.t=this.t.filter(x=>x.id!=id);Bus2.emit('task',{id,removed:true})} async process(){return{processed:0}}}
class Route{
  constructor(){this.rules=[
    {kw:['analizza','dati','metrica','logica'],agent:'analytica'},
    {kw:['idea','creativ','inventa'],agent:'spark'},
    {kw:['ordina','checklist','organizz','processo'],agent:'orderly'},
    {kw:['migliora','evolvi','ottimizza','scala'],agent:'growflow'},
    {kw:['empatia','tono','umano'],agent:'empathos'},
    {kw:['semplifica','focus','sintetizza'],agent:'calmmind'},
    {kw:['ribalta','inverti','remix'],agent:'wildshift'},
    {kw:['cad','3d','blueprint'],agent:'evoker_cad'},
    {kw:['video','filmato','storyboard'],agent:'evoker_media'},
    {kw:['foto','fotografi','immagine'],agent:'evoker_photo'},
    {kw:['audio','musica','suono'],agent:'evoker_audio'},
    {kw:['robot','rover','raspberry'],agent:'evoker_rover'},
  ]}
  list(){return this.rules}
  add(rule){this.rules.push(rule);Bus2.emit('route',rule)}
  remove(idx){this.rules.splice(idx,1);Bus2.emit('route',{idx,removed:true})}
  match(text){
    const l=String(text||'').toLowerCase()
    for(const r of this.rules)if(r.kw.some(k=>l.includes(k)))return r.agent
    return 'overseer'
  }
}

class Macross{
  async execute(c,p,onStep){
    Bus2.emit('macross',{c,p})
    logs.add('info','macross-start',{code:c})
    const parts=String(c||'').toUpperCase().replace('MACROSS-','').split('-')
    const pipe=[]
    const map={A:'analytica',S:'spark',W:'wildshift',G:'growflow',C:'calmmind',O:'orderly',E:'empathos'}
    for(const part of parts)for(const ch of part)if(map[ch])pipe.push(map[ch])
    if(!pipe.length) return {code:c,input:p,output:`⚠️ Codice MACROSS non valido: ${c}. Esempio: MACROSS-A-S-G`,pipeline:[],ts:Date.now()}
    let out=p?.input||p?.message||''
    const steps=[]
    for(const step of pipe){
      const r=await runner.run(step,{input:out,message:out})
      out=r.output
      steps.push({agent:step,output:r.output})
      onStep && onStep(step, r.output, steps.length, pipe.length)
    }
    logs.add('info','macross-done',{code:c,steps:pipe.length})
    return{code:c,input:p,output:out,pipeline:pipe,steps,ts:Date.now()}
  }
}

class Overseer{
  async handle(m){
    const aid=routing.match(m)
    logs.add('info','overseer-route',{agent:aid,msg:String(m).slice(0,80)})
    const res=await runner.run(aid,{message:m})
    return res.output
  }
  async handleStream(m, onChunk){
    const aid=routing.match(m)
    logs.add('info','overseer-route-stream',{agent:aid,msg:String(m).slice(0,80)})
    const res=await runner.stream(aid,{message:m}, onChunk)
    return res.output
  }
}

const runner=new AgentRunner()
const memory=new Mem()
const logs=new Log()
const tasks=new Task()
const routing=new Route()
const overseer=new Overseer()
const macross=new Macross()
const registry={list:()=>Object.values(agentsRegistry),get:id=>agentsRegistry[id]}
const MB={runner,overseer,memory,logs,tasks,routing,macross,registry,bus:Bus2,isReady:true}

// log iniziale
logs.add('info','runtime-boot',{agents:Object.keys(agentsRegistry).length})

export default MB
export {Bus2}
