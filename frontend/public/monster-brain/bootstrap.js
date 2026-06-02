// ===============================
//  MONSTER BRAIN — BOOTSTRAP
// ===============================

// 1) IMPORT CORE RUNTIME
import { agentsRegistry } from './agents/registry.js'
import { AgentRunner } from './agents/runner.js'

// 2) IMPORT ENGINES
import MemoryEngine from './memory/index.js'
import LogsEngine from './logs/index.js'
import TasksEngine from './tasks/index.js'
import RoutingEngine from './routing/index.js'
import OverseerEngine from './overseer/index.js'
import MacrossExecutor from './macross/executor.js'

// 3) IMPORT KEEPERS (si auto-registrano)
import './keepers/Analytica.js'
import './keepers/Spark.js'
import './keepers/Wildshift.js'
import './keepers/Growflow.js'
import './keepers/Calmmind.js'
import './keepers/Orderly.js'
import './keepers/Empathos.js'

// ===============================
// 4) INSTANTIATE CORE ENGINES
// ===============================

const memory = new MemoryEngine()
const logs = new LogsEngine()
const runner = new AgentRunner()
runner._registry = agentsRegistry
const tasks = new TasksEngine({ runner })
const routing = new RoutingEngine({ runner, registry: agentsRegistry })
const overseer = new OverseerEngine({ registry: agentsRegistry, runner })
const macross = new MacrossExecutor({ registry: agentsRegistry, runner })

// ===============================
// 5) EXPOSE GLOBAL SINGLETON
// ===============================

const MB = {
  registry: agentsRegistry,
  runner,
  overseer,
  macross,
  memory,
  routing,
  tasks,
  logs
}

// Node
global.MB = MB

// Browser
if (typeof window !== 'undefined') {
  window.MB = MB
}

export default MB
export { MB }
