class LogsEngine {
  constructor(options = {}) {
    this._logs = [];
    this._maxSize = typeof options.maxSize === 'number' && options.maxSize > 0 ? options.maxSize : 10000;
    this._levels = ['debug', 'info', 'warn', 'error'];
    this._seq = 0;
  }

  _now() { return Date.now(); }

  _serialize(v) {
    if (typeof v === 'string') return v;
    if (v === null || v === undefined) return String(v);
    try { return JSON.stringify(v); } catch (_) { return String(v); }
  }

  log(level, msg, ctx) {
    this._seq += 1;
    const safeLevel = this._levels.indexOf(level) >= 0 ? level : 'info';
    const entry = {
      id: 'log-' + this._seq,
      level: safeLevel,
      msg: this._serialize(msg),
      ctx: ctx !== undefined ? ctx : null,
      ts: this._now()
    };
    this._logs.push(entry);
    if (this._logs.length > this._maxSize) {
      this._logs.splice(0, this._logs.length - this._maxSize);
    }
    return entry;
  }

  debug(msg, ctx) { return this.log('debug', msg, ctx); }
  info(msg, ctx)  { return this.log('info', msg, ctx); }
  warn(msg, ctx)  { return this.log('warn', msg, ctx); }
  error(msg, ctx) { return this.log('error', msg, ctx); }

  list(filter) {
    if (!filter) return this._logs.slice();
    return this._logs.filter(l => {
      if (filter.level && l.level !== filter.level) return false;
      if (Array.isArray(filter.levels) && filter.levels.indexOf(l.level) < 0) return false;
      if (filter.from && l.ts < filter.from) return false;
      if (filter.to && l.ts > filter.to) return false;
      if (filter.search) {
        const s = String(filter.search).toLowerCase();
        if (!l.msg.toLowerCase().includes(s)) return false;
      }
      if (filter.ctxKey !== undefined && filter.ctxValue !== undefined) {
        if (!l.ctx || l.ctx[filter.ctxKey] !== filter.ctxValue) return false;
      }
      return true;
    });
  }

  timeline(filter) {
    return this.list(filter).slice().sort((a, b) => a.ts - b.ts);
  }

  count(level) {
    if (!level) return this._logs.length;
    return this._logs.filter(l => l.level === level).length;
  }

  countByLevel() {
    const result = {};
    this._levels.forEach(lvl => { result[lvl] = 0; });
    this._logs.forEach(l => { if (result[l.level] !== undefined) result[l.level] += 1; });
    return result;
  }

  clear(filter) {
    if (!filter) {
      this._logs.length = 0;
      return;
    }
    const keep = this._logs.filter(l => {
      const matches = (
        (!filter.level || l.level === filter.level) &&
        (!filter.from || l.ts >= filter.from) &&
        (!filter.to || l.ts <= filter.to)
      );
      return !matches;
    });
    this._logs = keep;
  }

  setMaxSize(n) {
    if (typeof n !== 'number' || n <= 0) return false;
    this._maxSize = n;
    if (this._logs.length > n) {
      this._logs.splice(0, this._logs.length - n);
    }
    return true;
  }

  size() {
    return this._logs.length;
  }
}

export default LogsEngine;
export { LogsEngine };
