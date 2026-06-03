import { agentsRegistry } from './registry.js'
export class AgentRunner {
  constructor(c={}){this.c=c}
  getAgent(id){
    const l=id.toLowerCase()
    return agentsRegistry[l]||Object.values(agentsRegistry).find(a=>a.name?.toLowerCase()===l)
  }
  async run(id,payload={}){
    const a=this.getAgent(id)
    if(!a)throw new Error(`Agent not found: ${id}`)
    const m=payload.message||payload.input||''
    const out={
      analytica:()=>`📊 **Analytica**\n🔍 Analysis: "${m.substring(0,80)}"\n📈 Structure and correlations identified.`,
      spark:()=>`💡 **Spark**\n✨ Idea: "${m.substring(0,60)}"\n🚀 Innovative concept.`,
      wildshift:()=>`🌀 **WildShift**\n⚡ Alternative version: ${m.split(' ').reverse().join(' ')}`,
      growflow:()=>`🌱 **GrowFlow**\n📈 Evolution: +30% efficiency, scalable.`,
      calmmind:()=>`🧘 **CalmMind**\n🎯 Focus: ${m.split(' ').slice(0,6).join(' ')}...`,
      orderly:()=>`📋 **Orderly**\n✅ Checklist: goals→resources→timeline→monitoring`,
      empathos:()=>`💬 **Empathos**\n💙 "${m.replace(/devi/g,'you could').replace(/urgente/g,'important')}"`,
      evoker_cad:()=>`📐 **Evoker-CAD**\n📏 Blueprint analyzed, 3D model generated.`,
      evoker_media:()=>`🎬 **Evoker-Media**\n🎥 Scenes detected, storyboard created.`,
      evoker_photo:()=>`📸 **Evoker-Photo**\n🖼️ Composition optimized, variants ready.`,
      evoker_audio:()=>`🎵 **Evoker-Audio**\n🎧 BPM detected, patterns generated.`,
      evoker_rover:()=>`🤖 **Evoker-Rover**\n🚀 Mission planned, waypoints set.`
    }
    const o=(out[a.id]||out[a.name?.toLowerCase()]||(()=>`✅ ${a.name}: processed.`))()
    return {agent:a.id,type:a.type,name:a.name,input:payload,output:o,ts:Date.now()}
  }
}
