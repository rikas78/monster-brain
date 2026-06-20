import {agentsRegistry} from './agents/registry.js'
import {AgentRunner} from './agents/runner.js'
import {Bus2} from './bus2.js'

class Mem{constructor(){this.d={}} snapshot(){return{ts:Date.now(),data:this.d}} get(k){return this.d[k]} set(k,v){this.d[k]=v;Bus2.emit('mem',{k,v})}}
class Log{constructor(){this.l=[]} add(s,m,d){this.l.push({s,m,d,ts:Date.now()});Bus2.emit('log',{s,m})} list(){return this.l}}
class Task{constructor(){this.t=[]} enqueue(t){this.t.push({...t,status:'pending',id:Date.now()});Bus2.emit('task',t)} list(){return this.t} async process(){return{processed:0}}}
class Route{list(){return[]}}

class Macross{
  async execute(c,p){
    Bus2.emit('macross',{c,p})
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
    }
    return{code:c,input:p,output:out,pipeline:pipe,steps,ts:Date.now()}
  }
}

class Overseer{
  async handle(m){
    const l=String(m||'').toLowerCase()
    // Routing per parole chiave (IT + EN)
    const routes=[
      {kw:['analizza','analisi','dato','dati','metrica','logica','correlaz','analysis','analyze','logic','data'],agent:'analytica'},
      {kw:['idea','creativ','inventa','immagina','create','invent','brainstorm'],agent:'spark'},
      {kw:['ordina','checklist','organizz','struttura','processo','order','structure','organize'],agent:'orderly'},
      {kw:['migliora','evolvi','ottimizza','scala','improve','evolve','optimize','grow'],agent:'growflow'},
      {kw:['empatia','sensibil','tono','umano','empathy','tone','communicate','message'],agent:'empathos'},
      {kw:['semplifica','chiarisci','focus','sintetizza','simplify','clarify'],agent:'calmmind'},
      {kw:['ribalta','inverti','remix','trasforma','twist','transform','remix'],agent:'wildshift'},
      {kw:['cad','disegno tecnico','3d','blueprint','progetto meccanico','modello cad'],agent:'evoker_cad'},
      {kw:['video','filmato','montaggio','storyboard','scena','footage'],agent:'evoker_media'},
      {kw:['foto','fotografi','immagine','ritocco','composizione','retouch','photo'],agent:'evoker_photo'},
      {kw:['audio','musica','suono','sound','bpm','traccia'],agent:'evoker_audio'},
      {kw:['robot','rover','raspberry','pi ','missione','waypoint'],agent:'evoker_rover'},
    ]
    let aid='overseer'
    for(const r of routes)if(r.kw.some(k=>l.includes(k))){aid=r.agent;break}
    const res=await runner.run(aid,{message:m})
    return res.output
  }
}

const runner=new AgentRunner()
const overseer=new Overseer()
const memory=new Mem()
const logs=new Log()
const tasks=new Task()
const routing=new Route()
const macross=new Macross()
const registry={list:()=>Object.values(agentsRegistry),get:id=>agentsRegistry[id]}
const MB={runner,overseer,memory,logs,tasks,routing,macross,registry,bus:Bus2,isReady:true}
export default MB
export {Bus2}
