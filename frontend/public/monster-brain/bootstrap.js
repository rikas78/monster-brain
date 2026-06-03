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
    const parts=c.toUpperCase().replace('MACROSS-','').split('-')
    const pipe=[]
    const map={A:'analytica',S:'spark',W:'wildshift',G:'growflow',C:'calmmind',O:'orderly',E:'empathos'}
    for(const part of parts)for(const ch of part)if(map[ch])pipe.push(map[ch])
    let out=p
    for(const step of pipe){const r=await runner.run(step,{input:out});out=r.output}
    return{code:c,input:p,output:out,pipeline:pipe,ts:Date.now()}
  }
}
class Overseer{
  async handle(m){
    const l=m.toLowerCase()
    const routes=[
      {kw:['analysis','analyze','logic','data'],agent:'analytica'},
      {kw:['create','idea','creative','invent'],agent:'spark'},
      {kw:['order','structure','checklist','organize'],agent:'orderly'},
      {kw:['improve','evolve','optimize'],agent:'growflow'},
      {kw:['tone','empathy','communicate','message'],agent:'empathos'},
      {kw:['simplify','clarify','focus'],agent:'calmmind'},
      {kw:['twist','change','remix','transform'],agent:'wildshift'},
      {kw:['cad','drawing','3d','blueprint'],agent:'evoker_cad'},
      {kw:['video','footage','montage','storyboard'],agent:'evoker_media'},
      {kw:['photo','image','retouch','composition'],agent:'evoker_photo'},
      {kw:['audio','music','sound'],agent:'evoker_audio'},
      {kw:['rover','raspberry','robot'],agent:'evoker_rover'}
    ]
    let aid='spark'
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
