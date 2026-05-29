class MemoryEngine {
  constructor() {
    this._store = new Map();
    this._timeline = [];
  }

  _now() { return Date.now(); }

  _serialize(v) {
    if (v === undefined) return 'undefined';
    try { return JSON.stringify(v); } catch (_) { return String(v); }
  }

  set(key, value) {
    if (typeof key !== 'string' || key.trim() === '') {
      throw new Error('MemoryEngine: invalid key');
    }
    const had = this._store.has(key);
    const prev = had ? this._store.get(key) : undefined;
    this._store.set(key, value);
    this._timeline.push({
      op: had ? 'update' : 'set',
      key,
      value,
      prev,
      ts: this._now()
    });
    return value;
  }

  get(key) {
    if (typeof key !== 'string') return null;
    return this._store.has(key) ? this._store.get(key) : null;
  }

  has(key) {
    return typeof key === 'string' && this._store.has(key);
  }

  delete(key) {
    if (!this.has(key)) return false;
    const prev = this._store.get(key);
    this._store.delete(key);
    this._timeline.push({ op: 'delete', key, prev, ts: this._now() });
    return true;
  }

  list() {
    return Array.from(this._store.entries()).map(([k, v]) => ({ key: k, value: v }));
  }

  keys() {
    return Array.from(this._store.keys());
  }

  values() {
    return Array.from(this._store.values());
  }

  size() {
    return this._store.size;
  }

  clear() {
    this._store.clear();
    this._timeline.push({ op: 'clear', ts: this._now() });
  }

  timeline(filter) {
    if (!filter) return this._timeline.slice();
    return this._timeline.filter(e =>
      (!filter.key || e.key === filter.key) &&
      (!filter.op || e.op === filter.op) &&
      (!filter.from || e.ts >= filter.from) &&
      (!filter.to || e.ts <= filter.to)
    );
  }

  snapshot() {
    const data = {};
    this._store.forEach((v, k) => { data[k] = v; });
    return { ts: this._now(), data };
  }

  restore(snapshot) {
    if (!snapshot || typeof snapshot !== 'object' || typeof snapshot.data !== 'object' || snapshot.data === null) {
      return false;
    }
    this._store.clear();
    Object.keys(snapshot.data).forEach(k => this._store.set(k, snapshot.data[k]));
    this._timeline.push({ op: 'restore', ts: this._now() });
    return true;
  }

  diff(snapA, snapB) {
    const a = (snapA && snapA.data) || {};
    const b = (snapB && snapB.data) || {};
    const added = [];
    const removed = [];
    const changed = [];
    Object.keys(b).forEach(k => {
      if (!Object.prototype.hasOwnProperty.call(a, k)) {
        added.push({ key: k, value: b[k] });
      } else if (this._serialize(a[k]) !== this._serialize(b[k])) {
        changed.push({ key: k, from: a[k], to: b[k] });
      }
    });
    Object.keys(a).forEach(k => {
      if (!Object.prototype.hasOwnProperty.call(b, k)) {
        removed.push({ key: k, value: a[k] });
      }
    });
    return {
      added,
      removed,
      changed,
      counts: { added: added.length, removed: removed.length, changed: changed.length }
    };
  }
}

export default MemoryEngine;
export { MemoryEngine };
