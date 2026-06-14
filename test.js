import { AgentRunner } from './agents/runner.js'

async function test() {
  const runner = new AgentRunner()

  const result = await runner.run('spark', {
    message: 'Genera un’idea creativa'
  })

  console.log(result)
}

test()
