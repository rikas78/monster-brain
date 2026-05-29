class TasksEngine {
  constructor({ runner } = {}) {
    this.runner = runner || null;
    this._tasks = new Map();
    this._queue = [];
    this._running = false;
    this._seq = 0;
  }

  _now() { return Date.now(); }

  _newId() {
    this._seq += 1;
    return 'task-' + this._now().toString(36) + '-' + this._seq;
  }

  enqueue(spec) {
    if (!spec || typeof spec !== 'object' || !spec.agent) {
      throw new Error('TasksEngine: invalid task spec');
    }
    const id = spec.id || this._newId();
    if (this._tasks.has(id)) {
      throw new Error('TasksEngine: duplicate task id');
    }
    const now = this._now();
    const task = {
      id,
      agent: spec.agent,
      payload: spec.payload !== undefined ? spec.payload : null,
      meta: spec.meta || {},
      status: 'pending',
      attempts: 0,
      maxRetries: typeof spec.maxRetries === 'number' ? spec.maxRetries : 0,
      retryDelay: typeof spec.retryDelay === 'number' ? spec.retryDelay : 0,
      result: null,
      error: null,
      createdAt: now,
      updatedAt: now,
      logs: []
    };
    this._tasks.set(id, task);
    this._queue.push(id);
    return task;
  }

  get(id) {
    return this._tasks.has(id) ? this._tasks.get(id) : null;
  }

  list(filter) {
    const all = Array.from(this._tasks.values());
    if (!filter) return all;
    return all.filter(t =>
      (!filter.status || t.status === filter.status) &&
      (!filter.agentId || (t.agent && t.agent.id === filter.agentId)) &&
      (!filter.from || t.createdAt >= filter.from) &&
      (!filter.to || t.createdAt <= filter.to)
    );
  }

  count(status) {
    if (!status) return this._tasks.size;
    return this.list({ status }).length;
  }

  cancel(id) {
    const t = this._tasks.get(id);
    if (!t) return false;
    if (t.status === 'success' || t.status === 'failed' || t.status === 'cancelled') return false;
    t.status = 'cancelled';
    t.updatedAt = this._now();
    t.logs.push({ ts: t.updatedAt, level: 'info', msg: 'cancelled' });
    const i = this._queue.indexOf(id);
    if (i >= 0) this._queue.splice(i, 1);
    return true;
  }

  clear(filter) {
    if (!filter) {
      this._tasks.clear();
      this._queue.length = 0;
      return;
    }
    const matching = this.list(filter);
    matching.forEach(t => {
      this._tasks.delete(t.id);
      const i = this._queue.indexOf(t.id);
      if (i >= 0) this._queue.splice(i, 1);
    });
  }

  pending() {
    return this._queue.slice();
  }

  async process() {
    if (this._running) return { processed: 0, alreadyRunning: true };
    this._running = true;
    let processed = 0;
    try {
      while (this._queue.length > 0) {
        const id = this._queue.shift();
        const task = this._tasks.get(id);
        if (!task) continue;
        if (task.status === 'cancelled') continue;
        await this._runOne(task);
        processed += 1;
      }
    } finally {
      this._running = false;
    }
    return { processed };
  }

  async _runOne(task) {
    if (!this.runner) {
      task.status = 'failed';
      task.error = { kind: 'NO_RUNNER', message: 'TasksEngine: runner not configured' };
      task.updatedAt = this._now();
      task.logs.push({ ts: task.updatedAt, level: 'error', msg: 'no runner' });
      return;
    }
    task.status = 'running';
    task.attempts += 1;
    task.updatedAt = this._now();
    task.logs.push({
      ts: task.updatedAt,
      level: 'info',
      msg: 'attempt ' + task.attempts + (task.maxRetries ? '/' + (task.maxRetries + 1) : '')
    });

    const r = await this.runner.run(task.agent, task.payload);
    task.result = r;
    task.updatedAt = this._now();

    if (r.ok) {
      task.status = 'success';
      task.logs.push({ ts: task.updatedAt, level: 'info', msg: 'success' });
      return;
    }

    if (task.attempts <= task.maxRetries) {
      task.status = 'pending';
      task.logs.push({
        ts: task.updatedAt,
        level: 'warn',
        msg: 'retry queued (attempts ' + task.attempts + '/' + task.maxRetries + ')'
      });
      if (task.retryDelay > 0) {
        await new Promise(res => setTimeout(res, task.retryDelay));
      }
      this._queue.push(task.id);
      return;
    }

    task.status = 'failed';
    task.error = r.error;
    task.logs.push({
      ts: task.updatedAt,
      level: 'error',
      msg: 'failed: ' + (r.error && r.error.kind)
    });
  }
}

export default TasksEngine;
export { TasksEngine };
