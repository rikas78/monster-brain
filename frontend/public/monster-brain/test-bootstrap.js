import MB from './bootstrap.js'

async function main() {
  console.log('registry:', MB.registry.list())
  console.log('spark:', await MB.runner.run('spark', { text: 'ciao' }))
  console.log('overseer:', await MB.overseer.handle('analizza questo testo'))
  console.log('macross:', await MB.macross.execute('MACROSS-A2-AO', 'test'))
  console.log('memory:', MB.memory.snapshot())
  MB.logs.info('bootstrap ok')
  console.log('logs:', MB.logs.list())
  console.log('routing rules:', MB.routing.list())
  MB.tasks.enqueue({ agent: 'spark', payload: 'ciao' })
  console.log('tasks process:', await MB.tasks.process())
}

main()
