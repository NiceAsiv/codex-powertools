// No user files or network. Drive real renderer timers with a controlled clock.
import fs from 'node:fs'
import assert from 'node:assert/strict'

export async function testLiveSpeed(browser){
  const page=await browser.newPage({offline:true})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  try{
    await page.clock.install({time:new Date('2026-01-01T00:00:00Z')})
    await page.clock.pauseAt(new Date('2026-01-01T00:00:02Z'))
    const html=fs.readFileSync(new URL('./Preview.html',import.meta.url),'utf8')
    await page.route('https://powertools.test/',route=>route.fulfill({body:html,contentType:'text/html'}))
    await page.goto('https://powertools.test/')
    await page.evaluate(()=>{
      const transcript=document.createElement('div')
      transcript.dataset.turnTranscript=''
      const item=document.createElement('div')
      item.dataset.responseUpdateThread='local:'+demo.id
      item.dataset.responseUpdateItem='reply'
      const content=document.createElement('div')
      content.className='MarkdownRoot'
      item.append(content)
      transcript.append(item)
      const duplicate=transcript.cloneNode(true)
      duplicate.hidden=true
      duplicate.firstChild.textContent='unrelated'.repeat(300)
      document.body.append(duplicate,transcript)
      const chip=()=>document.querySelector('[data-powertools-inline]')?.shadowRoot.querySelector('.speed')
      window.readSpeed=()=>chip()?.textContent.trim()
      window.postEvent=(method,params={},hostId='local')=>window.dispatchEvent(new MessageEvent('message',{
        data:{type:'mcp-notification',method,hostId,params:{threadId:demo.id,...params}},source:window
      }))
      window.startReply=(id='reply',phase='final_answer',threadId=demo.id,host='local')=>
        postEvent('item/started',{threadId,turnId:'current',item:{id,type:'agentMessage',phase},startedAtMs:Date.now()},host)
      window.appendChunk=n=>messageBody.append(document.createTextNode(typeof n==='string'?n:'a'.repeat(n)))
      window.messageBody=content
      window.clearText=()=>messageBody.replaceChildren()
      window.deliver=()=>{
        const sample={tokens:120,ms:2000,speed:60,t:Date.now(),cache:90}
        pt.receive(demo.id,'finished',{...stats,body:{series:[sample],count:1,avg:60,peak:60}})
      }
    })
    const read=()=>page.evaluate(()=>readSpeed())
    const chunk=async n=>{
      await page.evaluate(n=>appendChunk(n),n)
      await page.clock.runFor(500)
    }
    const estimate=async(chars,ms)=>{
      const speed=await read()
      assert.ok(speed.startsWith('≈'+(chars*220/ms).toFixed(1)),speed)
    }
    const baseline=await read()
    assert.equal(await page.evaluate(()=>!!pt.offerTokenizer||'needTokenizer' in pt.probe()),false)
    assert.match(baseline,/146\.3/)
    await page.evaluate(()=>{
      startReply('reply','commentary')
      startReply('reply','final_answer','other')
      startReply('reply','final_answer',demo.id,'remote')
      startReply('someone-else')
    })
    await chunk(90);await chunk(90)
    assert.equal(await read(),baseline)
    await page.evaluate(()=>{clearText();startReply()})
    await chunk(100)
    assert.equal(await read(),baseline)
    await page.evaluate(()=>startReply()) // Duplicate start must not reset time.
    await chunk(100)
    await estimate(200,1000)
    await page.evaluate(()=>pt.receive(demo.id,'partial',stats))
    await chunk(100)
    await estimate(300,1500)
    await page.evaluate(()=>{
      postEvent('turn/completed',{turn:{id:'previous',status:'interrupted'}})
      postEvent('item/started',{item:{id:'previous',type:'commandExecution'},startedAtMs:Date.now()-3000})
    })
    await chunk(140)
    await estimate(440,2000)
    await page.evaluate(()=>postEvent('thread/tokenUsage/updated'))
    await chunk(100)
    await estimate(540,2000)
    await page.evaluate(()=>deliver())
    const measured=await read()
    assert.match(measured,/^60\.0/)
    await page.evaluate(()=>postEvent('item/started',{item:{id:'tool',type:'commandExecution'}}))
    await chunk(300)
    assert.equal(await read(),measured)
    // Updates to the same text node, nested spans and hidden controls.
    await page.evaluate(()=>{
      clearText();startReply()
      const first=document.createTextNode('a'.repeat(120))
      const button=document.createElement('button')
      button.textContent='copy'.repeat(1000)
      messageBody.append(first,button)
    })
    await page.clock.runFor(500)
    await page.evaluate(()=>{
      const t=messageBody.firstChild
      t.appendData('a'.repeat(40));t.appendData('a'.repeat(30))
      const child=document.createElement('span')
      messageBody.append(child)
      child.append(document.createTextNode('a'.repeat(10)))
      const gutter=document.createElement('div')
      gutter.className='cm-gutters'
      gutter.textContent='9'.repeat(1000)
      messageBody.append(gutter)
    })
    await page.clock.runFor(500)
    await estimate(200,1000)
    await page.evaluate(()=>{
      messageBody.firstChild.replaceWith(document.createTextNode('a'.repeat(240)))
      messageBody.lastChild.hidden=true
    })
    await page.clock.runFor(500)
    await estimate(250,1500)
    await page.evaluate(()=>{
      const next=messageBody.cloneNode(false)
      messageBody.replaceWith(next)
      window.messageBody=next
      next.textContent='a'.repeat(300)
    })
    await page.clock.runFor(500)
    await estimate(300,2000)
    await page.evaluate(()=>deliver())

    // Simulate highlighted code. Completed nodes must not be rescanned on append.
    await page.evaluate(()=>{
      clearText();startReply()
      const pre=document.createElement('pre')
      messageBody.append(pre)
      window.earlierReads=0
      const get=Object.getOwnPropertyDescriptor(CharacterData.prototype,'data').get
      for(let i=0;i<160;i++){
        const line=document.createElement('span')
        const part=document.createTextNode('a'.repeat(20))
        Object.defineProperty(part,'data',{get(){earlierReads++;return get.call(this)}})
        line.append(part)
        pre.append(line)
      }
    })
    await page.clock.runFor(500)
    await page.evaluate(()=>{window.earlierReads=0})
    await chunk(400)
    await estimate(3600,1000)
    await chunk(600)
    await estimate(4200,1500)
    await page.evaluate(()=>{
      const line=messageBody.querySelector('pre').lastChild
      const replacement=document.createElement('span')
      replacement.textContent='a'.repeat(120)
      line.replaceWith(replacement)
    })
    await estimate(4200,1500)
    await page.clock.runFor(500)
    await estimate(4200,1500)
    await chunk(100)
    await estimate(4400,2500)
    assert.equal(await page.evaluate(()=>earlierReads),0,'replacement must not scan the previous lines')
    await page.evaluate(()=>postEvent('thread/tokenUsage/updated'))
    await chunk(100)
    await estimate(4500,2500)
    await page.evaluate(()=>deliver())
    assert.equal(await read(),measured)

    // A large batch may rebuild once. Overlapping edits and moving nodes
    // into or out of hidden controls must not count text twice.
    await page.evaluate(()=>{
      clearText();startReply()
      appendChunk(130)
    })
    await page.clock.runFor(500)
    await page.evaluate(()=>{
      const ignored=document.createElement('button')
      messageBody.append(ignored)
      ignored.append(messageBody.firstChild)
      for(let i=0;i<300;i++)appendChunk(1)
    })
    await page.clock.runFor(500)
    await estimate(300,1000)
    await page.evaluate(()=>{
      const part=messageBody.querySelector('button').firstChild
      messageBody.append(part)
      part.appendData('a'.repeat(20))
    })
    await page.clock.runFor(500)
    await estimate(450,1500)
    await page.evaluate(()=>deliver())

    for(const action of ['cancel','hidden','stalled','tool','logOnly','switch']){
      await page.evaluate(()=>{clearText();startReply()})
      await chunk(100);await chunk(130)
      assert.match(await read(),/^≈/)
      await page.evaluate(action=>{
        if(action==='cancel')postEvent('turn/completed',{turn:{status:'interrupted'}})
        if(action==='logOnly')pt.receive(demo.id,'no-timing',{...stats,lastTurnEnd:Date.now(),body:{series:[{speed:60}]}})
        if(action==='tool')postEvent('item/started',{item:{id:'tool',type:'commandExecution'}})
        if(action==='hidden'){
          Object.defineProperty(document,'hidden',{configurable:true,value:true})
          document.dispatchEvent(new Event('visibilitychange'))
          delete document.hidden
        }
        if(action==='switch'){
          document.querySelector('main').dataset.aboveComposerConversationId='019bfe00-0000-7000-8000-010000000003'
          pt.probe()
        }
      },action)
      if(action==='stalled')await page.clock.runFor(4600)
      if(action==='switch')assert.doesNotMatch(await read(),/^≈/)
      else assert.equal(await read(),measured,action)
    }
    await page.evaluate(()=>{
      document.querySelector('main').dataset.aboveComposerConversationId=demo.id
      pt.probe();clearText();startReply()
    })
    await chunk(100);await chunk(100)
    await estimate(200,1000)
    await page.evaluate(()=>{pt.dispose();startReply()})
    await chunk(100)
    assert.equal(await read(),undefined)
    assert.deepEqual(errors,[])
    console.log('OK: incremental estimates, DOM edits, adaptive sampling, log calibration, hidden duplicates and cancellation')
  }finally{await page.close()}
}
