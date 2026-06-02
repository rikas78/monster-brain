import AgentRegistry from './agents/registry.js';
import AgentRunner from './agents/runner.js';
import OverseerEngine from './overseer/index.js';
import MacrossExecutor from './macross/executor.js';
import MemoryEngine from './memory/index.js';
import RoutingEngine from './routing/index.js';
import TasksEngine from './tasks/index.js';
import LogsEngine from './logs/index.js';

const agentsRegistry = new AgentRegistry();
const logs           = new LogsEngine({ maxSize: 5000 });
const memory         = new MemoryEngine();

const agentRunner = new AgentRunner({
  timeout: 30000,
  beforeRun: ({ ctx }) => {
    logs.debug('agent.start', {
      runId: ctx.runId,
      agentId: ctx.agentId,
      agentName: ctx.agentName
    });
  },
  afterRun: ({ ctx, data }) => {
    logs.info('agent.success', {
      runId: ctx.runId,
      agentId: ctx.agentId,
      hasData: data != null
    });
  },
  onError: ({ ctx, error }) => {
    logs.error('agent.fail', {
      runId: ctx.runId,
      agentId: ctx.agentId,
      kind: error && error.kind,
      message: error && error.message
    });
  }
});

const overseer = new OverseerEngine({ registry: agentsRegistry, runner: agentRunner });
const macross  = new MacrossExecutor({ registry: agentsRegistry, runner: agentRunner });
const routing  = new RoutingEngine({ runner: agentRunner, registry: agentsRegistry });
const tasks    = new TasksEngine({ runner: agentRunner });

function register(instance) {
  return agentsRegistry.register(instance);
}

function registerMany(instances) {
  if (!Array.isArray(instances)) {
    throw new Error('bootstrap.registerMany: expected array');
  }
  const registered = [];
  const failed = [];
  for (const inst of instances) {
    try {
      agentsRegistry.register(inst);
      registered.push(inst.id);
    } catch (e) {
      failed.push({ id: inst && inst.id, message: e.message });
    }
  }
  logs.info('keepers.registered', { count: registered.length, ids: registered, failed });
  return { registered, failed };
}

async function runByOverseer(input, options) {
  return overseer.handle(input, options);
}

async function runMacross(code, payload, options) {
  return macross.execute(code, payload, options);
}

function listKeepers() {
  return agentsRegistry.list().map(k => ({
    id: k.id,
    name: k.name,
    role: k.role,
    power: k.power,
    traits: k.traits
  }));
}

async function selfTest() {
  const probe = {
    id: '__probe',
    name: 'Probe',
    role: 'self-test',
    traits: ['test', 'probe'],
    power: 1,
    run(ctx) {
      return { echoed: ctx && ctx.payload };
    }
  };
  try { agentsRegistry.register(probe); } catch (_) { /* already registered */ }
  const result = await agentRunner.run(probe, 'ping');
  const ok = !!(result && result.ok && result.data && result.data.echoed === 'ping');
  logs.info('bootstrap.selfTest', { ok, runId: result && result.runId });
  return {
    ok,
    runtime: {
      registry: agentsRegistry.list().length,
      logs: logs.size(),
      memory: memory.size(),
      tasks: tasks.count(),
      rules: routing.list().length
    },
    sample: result
  };
}

function snapshot() {
  return {
    ts: Date.now(),
    keepers: listKeepers(),
    memory: memory.snapshot(),
    tasksByStatus: {
      pending:   tasks.count('pending'),
      running:   tasks.count('running'),
      success:   tasks.count('success'),
      failed:    tasks.count('failed'),
      cancelled: tasks.count('cancelled')
    },
    logsByLevel: logs.countByLevel(),
    rules: routing.list().length
  };
}

const MB = {
  registry: agentsRegistry,
  runner: agentRunner,
  overseer,
  macross,
  memory,
  routing,
  tasks,
  logs,
  register,
  registerMany,
  runByOverseer,
  runMacross,
  listKeepers,
  selfTest,
  snapshot
};

if (typeof window !== 'undefined') {
  window.MB = MB;
  window.agentsRegistry = agentsRegistry;
}
if (typeof globalThis !== 'undefined') {
  globalThis.agentsRegistry = agentsRegistry;
}

export {
  agentsRegistry,
  agentRunner,
  overseer,
  macross,
  memory,
  routing,
  tasks,
  logs,
  register,
  registerMany,
  runByOverseer,
  runMacross,
  listKeepers,
  selfTest,
  snapshot
};

export default MB;
