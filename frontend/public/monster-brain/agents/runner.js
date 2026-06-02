/**
 * AgentRunner
 * =================================================================
 * Esegue agenti in modo controllato e sicuro.
 * Zero dipendenze esterne. Zero UI. Zero fetch. Pure JS.
 *
 * Responsabilità:
 *   1. Validazione struttura agente
 *   2. Validazione payload (mini-schema integrato)
 *   3. Creazione AgentContext
 *   4. Esecuzione sicura (try/catch + timeout opzionale)
 *   5. Cattura errori → AgentResult strutturato
 *   6. Hook lifecycle: beforeRun / afterRun / onError
 *
 * Contratto Agent atteso:
 *   {
 *     id:           string,        // required, non vuoto
 *     name:         string,        // required, non vuoto
 *     version?:     string,
 *     description?: string,
 *     inputSchema?: object,        // mini-schema opzionale (vedi sotto)
 *     run:          (ctx) => any   // required, sync o async
 *   }
 *
 * Mini-schema supportato (sottoinsieme JSON Schema):
 *   {
 *     type: 'object'|'string'|'number'|'integer'|'boolean'|'array'|'any',
 *     required?: string[],                       // solo per type 'object'
 *     properties?: { [key]: subschema },         // solo per type 'object'
 *     items?: subschema,                         // solo per type 'array'
 *     enum?: any[],
 *     min?: number,                              // length (string|array) o valore (number)
 *     max?: number
 *   }
 *
 * Forma di AgentResult:
 *   {
 *     ok: boolean,
 *     runId: string,
 *     agentId: string,
 *     agentName: string,
 *     data: any | null,                          // valorizzato se ok===true
 *     error: { kind, message, stack?, details?, cause? } | null,
 *     startedAt: number,                         // epoch ms
 *     finishedAt: number,                        // epoch ms
 *     durationMs: number,
 *     logs: Array<{ level, msg, ts }>,
 *     meta: object
 *   }
 *
 * Esempio d'uso:
 *   const runner = new AgentRunner({
 *     beforeRun: ({ ctx }) => { ctx.log.info('start'); },
 *     afterRun:  ({ ctx, data }) => { ctx.log.info('done'); },
 *     onError:   ({ ctx, error }) => { ctx.log.error(error.message); },
 *     timeout:   10000
 *   });
 *
 *   const agent = {
 *     id: 'echo',
 *     name: 'Echo',
 *     inputSchema: { type: 'object', required: ['text'], properties: { text: { type: 'string' } } },
 *     run: async (ctx) => ({ echoed: ctx.payload.text })
 *   };
 *
 *   const result = await runner.run(agent, { text: 'ciao' });
 *   // result.ok === true, result.data === { echoed: 'ciao' }
 * =================================================================
 */

class AgentRunner {

  /** Tipi di errore standardizzati emessi dal runner. */
  static ERROR_KINDS = Object.freeze({
    VALIDATION_AGENT:       'VALIDATION_AGENT',
    VALIDATION_PAYLOAD:     'VALIDATION_PAYLOAD',
    HOOK_BEFORE:            'HOOK_BEFORE',
    HOOK_AFTER:             'HOOK_AFTER',
    HOOK_ON_ERROR:          'HOOK_ON_ERROR',
    TIMEOUT:                'TIMEOUT',
    AGENT_THREW:            'AGENT_THREW',
    AGENT_RETURNED_INVALID: 'AGENT_RETURNED_INVALID',
    CANCELLED:              'CANCELLED',
    UNKNOWN:                'UNKNOWN',
  });

  /**
   * @param {object} options
   * @param {(payload:{ctx:AgentContext})=>void|Promise<void>} [options.beforeRun]
   * @param {(payload:{ctx:AgentContext, data:any})=>void|Promise<void>} [options.afterRun]
   * @param {(payload:{ctx:AgentContext, error:AgentError})=>void|Promise<void>} [options.onError]
   * @param {number} [options.timeout=30000]  Timeout di default in ms (0 = nessun timeout)
   * @param {()=>number} [options.now]        Override clock (testing)
   * @param {()=>string} [options.uid]        Override runId generator (testing)
   */
  constructor(options = {}) {
    if (options !== null && typeof options !== 'object') {
      throw new TypeError('AgentRunner: options must be an object');
    }
    this.options = {
      beforeRun: typeof options.beforeRun === 'function' ? options.beforeRun : null,
      afterRun:  typeof options.afterRun  === 'function' ? options.afterRun  : null,
      onError:   typeof options.onError   === 'function' ? options.onError   : null,
      timeout:   typeof options.timeout   === 'number'   ? options.timeout   : 30000,
      now:       typeof options.now       === 'function' ? options.now       : () => Date.now(),
      uid:       typeof options.uid       === 'function' ? options.uid       : AgentRunner._defaultUid,
    };
  }

  // ===============================================================
  // STATIC HELPERS
  // ===============================================================

  static _defaultUid() {
    return 'run-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  static _isPlainObject(v) {
    if (v === null || typeof v !== 'object' || Array.isArray(v)) return false;
    const proto = Object.getPrototypeOf(v);
    return proto === Object.prototype || proto === null;
  }

  /**
   * Determina il "tipo" semantico di un valore secondo il mini-schema.
   * @returns {'null'|'string'|'number'|'integer'|'boolean'|'array'|'object'|'undefined'|'function'}
   */
  static _typeOf(v) {
    if (v === null) return 'null';
    if (Array.isArray(v)) return 'array';
    if (typeof v === 'number' && Number.isInteger(v)) return 'integer';
    return typeof v;
  }

  /**
   * Converte qualunque eccezione/oggetto in un AgentError normalizzato.
   * @returns {AgentError}
   */
  static _toError(e, kind) {
    const fallbackKind = kind || AgentRunner.ERROR_KINDS.UNKNOWN;
    if (!e) return { kind: fallbackKind, message: 'Unknown error', stack: null };

    // Già nella forma AgentError
    if (typeof e === 'object' && typeof e.kind === 'string' && typeof e.message === 'string') {
      return {
        kind: e.kind || fallbackKind,
        message: e.message,
        stack: e.stack || null,
        details: e.details || undefined,
        cause: e.cause || undefined,
      };
    }

    // Error standard
    if (e instanceof Error) {
      return {
        kind: e.__kind || fallbackKind,
        message: e.message || String(e),
        stack: e.stack || null,
        cause: e.cause || undefined,
      };
    }

    // Stringa o altro
    return {
      kind: fallbackKind,
      message: typeof e === 'string' ? e : (() => { try { return JSON.stringify(e); } catch (_) { return String(e); } })(),
      stack: null,
    };
  }

  // ===============================================================
  // VALIDAZIONE AGENTE
  // ===============================================================

  /**
   * Verifica che l'oggetto agente rispetti il contratto minimo.
   * @returns {{ok: boolean, errors: string[]}}
   */
  static validateAgent(agent) {
    const errors = [];
    if (!agent || typeof agent !== 'object' || Array.isArray(agent)) {
      errors.push('Agent must be an object');
      return { ok: false, errors };
    }
    if (typeof agent.id !== 'string' || agent.id.trim() === '') {
      errors.push('Agent.id must be a non-empty string');
    }
    if (typeof agent.name !== 'string' || agent.name.trim() === '') {
      errors.push('Agent.name must be a non-empty string');
    }
    if (typeof agent.run !== 'function') {
      errors.push('Agent.run must be a function');
    }
    if (agent.version !== undefined && typeof agent.version !== 'string') {
      errors.push('Agent.version, if provided, must be a string');
    }
    if (agent.description !== undefined && typeof agent.description !== 'string') {
      errors.push('Agent.description, if provided, must be a string');
    }
    if (agent.inputSchema !== undefined && !AgentRunner._isPlainObject(agent.inputSchema)) {
      errors.push('Agent.inputSchema, if provided, must be a plain object');
    }
    return { ok: errors.length === 0, errors };
  }

  // ===============================================================
  // VALIDAZIONE PAYLOAD (mini-schema)
  // ===============================================================

  /**
   * Valida il payload rispetto allo schema dell'agente (se presente).
   * Se l'agente non dichiara `inputSchema`, qualsiasi payload è considerato valido.
   * @returns {{ok: boolean, errors: string[]}}
   */
  static validatePayload(agent, payload) {
    const errors = [];
    if (!agent || !agent.inputSchema) return { ok: true, errors };
    AgentRunner._validateAgainstSchema(payload, agent.inputSchema, '', errors);
    return { ok: errors.length === 0, errors };
  }

  static _validateAgainstSchema(value, schema, path, errors) {
    if (!AgentRunner._isPlainObject(schema)) return;
    const expected = schema.type || 'any';
    const actual = AgentRunner._typeOf(value);
    const where = path || 'payload';

    // Type check
    if (expected !== 'any') {
      let typeOk = false;
      if (expected === actual) typeOk = true;
      else if (expected === 'number' && actual === 'integer') typeOk = true;
      else if (expected === 'object' && actual === 'object') typeOk = true;

      if (!typeOk) {
        errors.push(`${where}: expected ${expected}, got ${actual}`);
        return; // Inutile proseguire se il tipo non torna
      }
    }

    // Enum
    if (Array.isArray(schema.enum)) {
      if (!schema.enum.some((v) => v === value)) {
        errors.push(`${where}: value not in enum [${schema.enum.map(String).join(', ')}]`);
      }
    }

    // Min/Max
    if (typeof schema.min === 'number') {
      if (actual === 'string' || actual === 'array') {
        if (value.length < schema.min) errors.push(`${where}: length ${value.length} < min ${schema.min}`);
      } else if (actual === 'number' || actual === 'integer') {
        if (value < schema.min) errors.push(`${where}: value ${value} < min ${schema.min}`);
      }
    }
    if (typeof schema.max === 'number') {
      if (actual === 'string' || actual === 'array') {
        if (value.length > schema.max) errors.push(`${where}: length ${value.length} > max ${schema.max}`);
      } else if (actual === 'number' || actual === 'integer') {
        if (value > schema.max) errors.push(`${where}: value ${value} > max ${schema.max}`);
      }
    }

    // Object: required + nested properties
    if (expected === 'object' && AgentRunner._isPlainObject(value)) {
      if (Array.isArray(schema.required)) {
        for (const key of schema.required) {
          if (!Object.prototype.hasOwnProperty.call(value, key)) {
            errors.push(`${where}: missing required field "${key}"`);
          }
        }
      }
      if (AgentRunner._isPlainObject(schema.properties)) {
        for (const key of Object.keys(schema.properties)) {
          if (Object.prototype.hasOwnProperty.call(value, key)) {
            AgentRunner._validateAgainstSchema(
              value[key],
              schema.properties[key],
              path ? `${path}.${key}` : key,
              errors
            );
          }
        }
      }
    }

    // Array: items
    if (expected === 'array' && Array.isArray(value) && AgentRunner._isPlainObject(schema.items)) {
      value.forEach((item, i) => {
        AgentRunner._validateAgainstSchema(
          item,
          schema.items,
          `${where}[${i}]`,
          errors
        );
      });
    }
  }

  // ===============================================================
  // CREAZIONE EXECUTION CONTEXT
  // ===============================================================

  /**
   * Costruisce l'AgentContext che verrà passato all'agente in `run(ctx)`.
   * Espone: payload (clonato superficialmente), log helper, cancel, meta.
   * @returns {AgentContext}
   */
  createContext(agent, payload, options = {}) {
    const startedAt = this.options.now();
    const runId = (options && options.runId) || this.options.uid();
    const logs = [];

    const pushLog = (level, args) => {
      let msg;
      if (args.length === 0) msg = '';
      else if (args.length === 1) msg = (typeof args[0] === 'string') ? args[0] : AgentRunner._safeStringify(args[0]);
      else msg = args.map((a) => (typeof a === 'string' ? a : AgentRunner._safeStringify(a))).join(' ');
      logs.push({ level, msg, ts: this.options.now() });
    };

    const cancellation = { cancelled: false, reason: null };
    const cancel = (reason) => {
      cancellation.cancelled = true;
      cancellation.reason = typeof reason === 'string' ? reason : 'cancelled';
    };

    // Payload: clone superficiale per evitare mutazioni accidentali dell'oggetto originale.
    let safePayload = payload;
    if (AgentRunner._isPlainObject(payload)) safePayload = { ...payload };
    else if (Array.isArray(payload)) safePayload = payload.slice();

    return {
      runId,
      agentId: agent.id,
      agentName: agent.name,
      agentVersion: agent.version || '0.0.0',
      payload: safePayload,
      startedAt,
      meta: AgentRunner._isPlainObject(options.meta) ? { ...options.meta } : {},
      logs,
      log: {
        info:  (...a) => pushLog('info',  a),
        warn:  (...a) => pushLog('warn',  a),
        error: (...a) => pushLog('error', a),
        debug: (...a) => pushLog('debug', a),
      },
      cancellation,
      cancel,
      isCancelled: () => cancellation.cancelled,
    };
  }

  static _safeStringify(v) {
    try { return JSON.stringify(v); } catch (_) { return String(v); }
  }

  // ===============================================================
  // HOOK EXECUTION (safe wrapper)
  // ===============================================================

  /**
   * Esegue un hook in modo sicuro. Se l'hook lancia, l'errore è catturato
   * e ritornato come AgentError con kind appropriato.
   * Hook mai eseguito (null/undefined) ⇒ ok=true silenzioso.
   */
  async _runHook(hook, hookPayload, errorKind) {
    if (typeof hook !== 'function') return { ok: true };
    try {
      await hook(hookPayload);
      return { ok: true };
    } catch (e) {
      return { ok: false, error: AgentRunner._toError(e, errorKind) };
    }
  }

  // ===============================================================
  // ESECUZIONE CON TIMEOUT
  // ===============================================================

  _execWithTimeout(agent, ctx, timeoutMs) {
    const exec = new Promise((resolve, reject) => {
      Promise.resolve()
        .then(() => agent.run(ctx))
        .then(resolve, reject);
    });

    if (!timeoutMs || timeoutMs <= 0) return exec;

    let timer = null;
    const timeoutPromise = new Promise((_, reject) => {
      timer = setTimeout(() => {
        if (typeof ctx.cancel === 'function') ctx.cancel('timeout');
        const err = new Error(`Agent "${ctx.agentId}" timed out after ${timeoutMs}ms`);
        err.__kind = AgentRunner.ERROR_KINDS.TIMEOUT;
        reject(err);
      }, timeoutMs);
    });

    return Promise.race([exec, timeoutPromise]).then(
      (v) => { if (timer) clearTimeout(timer); return v; },
      (e) => { if (timer) clearTimeout(timer); throw e; }
    );
  }

  // ===============================================================
  // BUILDERS PER AGENT RESULT
  // ===============================================================

  _buildResult(ctx, { ok, data = null, error = null }) {
    const finishedAt = this.options.now();
    return {
      ok: !!ok,
      runId: ctx.runId,
      agentId: ctx.agentId,
      agentName: ctx.agentName,
      data: ok ? (data === undefined ? null : data) : null,
      error: ok ? null : (error || { kind: AgentRunner.ERROR_KINDS.UNKNOWN, message: 'Unknown error', stack: null }),
      startedAt: ctx.startedAt,
      finishedAt,
      durationMs: Math.max(0, finishedAt - ctx.startedAt),
      logs: Array.isArray(ctx.logs) ? ctx.logs.slice() : [],
      meta: ctx.meta || {},
    };
  }

  /**
   * Costruisce un context "sintetico" per errori che avvengono PRIMA della
   * creazione del context reale (es. validazione agente fallita).
   */
  _buildSyntheticContext(agent, payload, options) {
    return {
      runId: (options && options.runId) || this.options.uid(),
      agentId:      (agent && typeof agent.id === 'string')   ? agent.id      : 'unknown',
      agentName:    (agent && typeof agent.name === 'string') ? agent.name    : 'unknown',
      agentVersion: (agent && typeof agent.version === 'string') ? agent.version : '0.0.0',
      payload,
      startedAt: this.options.now(),
      meta: (options && AgentRunner._isPlainObject(options.meta)) ? { ...options.meta } : {},
      logs: [],
    };
  }

  // ===============================================================
  // RUN — entry point principale
  // ===============================================================

  /**
   * Esegue un agente end-to-end:
   *   validateAgent → validatePayload → createContext
   *   → beforeRun → agent.run (timeout) → afterRun | onError
   *   → AgentResult
   *
   * @param {Agent} agent
   * @param {any}   payload
   * @param {object} [options]
   * @param {number} [options.timeout]      Override del timeout per questa run
   * @param {object} [options.meta]         Metadata custom (finisce in ctx.meta)
   * @param {string} [options.runId]        Forza un runId specifico
   * @returns {Promise<AgentResult>}
   */
  async run(agent, payload, options = {}) {
    if (options !== null && typeof options !== 'object') options = {};

    if (typeof agent === 'string') {
      let _reg = null;
      try {
        if (typeof require === 'function') {
          const _mod = require('./registry.js');
          _reg = (_mod && _mod.agentsRegistry) || null;
        }
      } catch (_) { /* registry not available */ }
      if (!_reg && typeof globalThis !== 'undefined') {
        _reg = (globalThis.MB && globalThis.MB.registry) || globalThis.agentsRegistry || null;
      }
      if (_reg) {
        const direct = (typeof _reg.get === 'function') ? _reg.get(agent) : null;
        if (direct) {
          agent = direct;
        } else if (typeof _reg.list === 'function') {
          const all = _reg.list();
          const needle = agent.toLowerCase();
          const byId   = all.find(k => k && typeof k.id === 'string' && k.id.toLowerCase() === needle);
          const byName = all.find(k => k && typeof k.name === 'string' && k.name.toLowerCase() === needle);
          agent = byId || byName || agent;
        }
      }
    }

    // ---- 1. Validazione agente ----
    const agentCheck = AgentRunner.validateAgent(agent);
    if (!agentCheck.ok) {
      const ctx = this._buildSyntheticContext(agent, payload, options);
      const error = {
        kind: AgentRunner.ERROR_KINDS.VALIDATION_AGENT,
        message: 'Agent validation failed',
        details: agentCheck.errors,
        stack: null,
      };
      await this._runHook(this.options.onError, { ctx, error }, AgentRunner.ERROR_KINDS.HOOK_ON_ERROR);
      return this._buildResult(ctx, { ok: false, error });
    }

    // ---- 2. Validazione payload ----
    const payloadCheck = AgentRunner.validatePayload(agent, payload);
    if (!payloadCheck.ok) {
      const ctx = this._buildSyntheticContext(agent, payload, options);
      const error = {
        kind: AgentRunner.ERROR_KINDS.VALIDATION_PAYLOAD,
        message: 'Payload validation failed',
        details: payloadCheck.errors,
        stack: null,
      };
      await this._runHook(this.options.onError, { ctx, error }, AgentRunner.ERROR_KINDS.HOOK_ON_ERROR);
      return this._buildResult(ctx, { ok: false, error });
    }

    // ---- 3. Creazione context ----
    const ctx = this.createContext(agent, payload, options);

    // ---- 4. Hook beforeRun ----
    const before = await this._runHook(this.options.beforeRun, { ctx }, AgentRunner.ERROR_KINDS.HOOK_BEFORE);
    if (!before.ok) {
      await this._runHook(this.options.onError, { ctx, error: before.error }, AgentRunner.ERROR_KINDS.HOOK_ON_ERROR);
      return this._buildResult(ctx, { ok: false, error: before.error });
    }

    // ---- 5. Esecuzione sicura dell'agente ----
    const timeoutMs = typeof options.timeout === 'number' ? options.timeout : this.options.timeout;
    let exec;
    try {
      const data = await this._execWithTimeout(agent, ctx, timeoutMs);

      // 5a. L'agente è stato cancellato durante l'esecuzione
      if (ctx.cancellation && ctx.cancellation.cancelled) {
        exec = {
          ok: false,
          error: {
            kind: AgentRunner.ERROR_KINDS.CANCELLED,
            message: ctx.cancellation.reason || 'cancelled',
            stack: null,
          },
        };
      }
      // 5b. L'agente ha ritornato un AgentResult-like di errore ({ok:false, error})
      else if (AgentRunner._isPlainObject(data) && data.ok === false && data.error) {
        exec = {
          ok: false,
          error: AgentRunner._toError(data.error, data.error.kind || AgentRunner.ERROR_KINDS.AGENT_THREW),
        };
      }
      // 5c. Successo: il valore ritornato diventa result.data
      else {
        exec = { ok: true, data };
      }
    } catch (e) {
      const kind = (e && e.__kind === AgentRunner.ERROR_KINDS.TIMEOUT)
        ? AgentRunner.ERROR_KINDS.TIMEOUT
        : AgentRunner.ERROR_KINDS.AGENT_THREW;
      exec = { ok: false, error: AgentRunner._toError(e, kind) };
    }

    // ---- 6. afterRun (su successo) oppure onError (su fallimento) ----
    if (exec.ok) {
      const after = await this._runHook(this.options.afterRun, { ctx, data: exec.data }, AgentRunner.ERROR_KINDS.HOOK_AFTER);
      if (!after.ok) {
        await this._runHook(this.options.onError, { ctx, error: after.error }, AgentRunner.ERROR_KINDS.HOOK_ON_ERROR);
        return this._buildResult(ctx, { ok: false, error: after.error });
      }
      return this._buildResult(ctx, { ok: true, data: exec.data });
    } else {
      await this._runHook(this.options.onError, { ctx, error: exec.error }, AgentRunner.ERROR_KINDS.HOOK_ON_ERROR);
      return this._buildResult(ctx, { ok: false, error: exec.error });
    }
  }
}

// =================================================================
// EXPORT (compatibile con CommonJS e browser globals)
// =================================================================
if (typeof module !== 'undefined' && module.exports) {
  module.exports = AgentRunner;
  module.exports.AgentRunner = AgentRunner;
}
if (typeof window !== 'undefined') {
  window.AgentRunner = AgentRunner;
}
