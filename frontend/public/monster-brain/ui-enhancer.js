(function(){
  async function waitFor(condition, timeout=5000){
    const start=Date.now()
    while(!condition() && Date.now()-start<timeout) await new Promise(r=>setTimeout(r,100))
  }
  waitFor(()=>window._UIAdapter).then(()=>{
    console.log('🎤 UI Enhancer active')
    const inputArea = document.querySelector('.input-area, .chat-input-container, [class*="input"]')
    if(inputArea && !document.getElementById('mb-mic')){
      const mic=document.createElement('button')
      mic.id='mb-mic'
      mic.textContent='🎤'
      mic.style.cssText='margin-left:8px; padding:8px 12px; border-radius:50%; background:#3a7bff; border:none; cursor:pointer;'
      mic.onclick=()=>{
        const SpeechRecognition=window.SpeechRecognition||window.webkitSpeechRecognition
        if(!SpeechRecognition){alert('Microphone not supported');return}
        const rec=new SpeechRecognition()
        rec.lang='it-IT'
        rec.onresult=e=>{
          const text=e.results[0][0].transcript
          const inp=document.querySelector('input[type="text"], textarea')
          if(inp) inp.value=text
          const sendBtn=document.querySelector('button[class*="send"], .btn-primary')
          if(sendBtn) sendBtn.click()
          else if(window.sendChatMessage) window.sendChatMessage()
        }
        rec.start()
      }
      inputArea.appendChild(mic)
    }
    if(inputArea && !document.getElementById('mb-file')){
      const fileInput=document.createElement('input')
      fileInput.id='mb-file'
      fileInput.type='file'
      fileInput.multiple=true
      fileInput.style.marginRight='8px'
      fileInput.onchange=async e=>{
        const files=Array.from(e.target.files)
        for(const file of files){
          const content=await file.text()
          await window._UIAdapter.runKeeper('analytica',{filename:file.name,content,type:file.type})
        }
        alert(`✅ Analyzed ${files.length} file(s)`)
      }
      inputArea.prepend(fileInput)
    }
    const chatDiv=document.querySelector('#chat-scroll, .chat-messages')
    if(chatDiv){
      const observer=new MutationObserver(muts=>{
        for(const m of muts){
          for(const node of m.addedNodes){
            if(node.nodeType===1 && node.innerText?.includes('Overseer')){
              const text=node.innerText.replace(/Overseer:|🧠|📚/g,'').trim()
              if(text && text.length>5){
                const utterance=new SpeechSynthesisUtterance(text)
                utterance.lang='it-IT'
                window.speechSynthesis.cancel()
                window.speechSynthesis.speak(utterance)
              }
            }
          }
        }
      })
      observer.observe(chatDiv,{childList:true,subtree:true})
    }
    const agentsGrid=document.getElementById('agents-grid')
    if(agentsGrid){
      const keepers=window._UIAdapter.getRegistry().filter(a=>a.type==='keeper')
      agentsGrid.innerHTML=''
      keepers.forEach(k=>{
        const chip=document.createElement('div')
        chip.className='agent-chip active'
        chip.innerHTML=`<span class="ag-name">${k.name}</span><span class="ag-id">(${k.id})</span>`
        agentsGrid.appendChild(chip)
      })
    }
  })
})();
