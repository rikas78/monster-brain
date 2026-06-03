export const Bus2={
  _l:{},
  on(e,h){if(!this._l[e])this._l[e]=[];this._l[e].push(h);return()=>this.off(e,h)},
  off(e,h){if(!this._l[e])return;this._l[e]=this._l[e].filter(f=>f!==h)},
  emit(e,p){(this._l[e]||[]).forEach(h=>{try{h(p)}catch(e){}})},
  async emitAsync(e,p){return await Promise.all((this._l[e]||[]).map(h=>h(p)))},
  getEvents(){return Object.keys(this._l)},
  clear(){this._l={}}
}
window.Bus2=Bus2
