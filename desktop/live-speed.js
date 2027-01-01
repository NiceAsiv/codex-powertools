  // We only need a provisional rate until Codex reports the completed reply.
  // Keep numeric contributions per text node, never an extra copy of the reply.
  let live=null,liveRate=null
  const skipReply='button,svg,style,script,[aria-hidden=true],[hidden],.cm-gutters,[data-line-number],[data-user-message-bubble]'
  function estimateText(text){
    // Rough hundredths of a token per UTF-16 unit. Latin letters and spaces
    // commonly merge, punctuation and CJK cost more per character.
    let units=0
    for(let i=0;i<text.length;i++){
      const c=text.charCodeAt(i)
      if(c<=32)units+=10
      else if(c>=65&&c<=90||c>=97&&c<=122)units+=22
      else if(c>=48&&c<=57)units+=40
      else if(c<0x2e80)units+=60
      else units+=93
    }
    return units
  }
  function stopLive(paint=true){
    if(!live)return
    clearInterval(live.timer)
    clearTimeout(live.finalTimer)
    live.observer?.disconnect()
    live=null
    const changed=liveRate!==null
    liveRate=null
    if(paint&&changed)for(const v of views)v.refreshSpeed()
  }
  // Coalesce mutations without walking the DOM on every streamed chunk.
  function queueReply(r,records){
    if(r.rebuild)return
    for(const m of records){
      if(m.type!=='childList'&&r.dirty.size<256){
        r.dirty.add(m.target)
        continue
      }
      // Bound the queue on a large Markdown re-render. Smaller replacements
      // only invalidate the removed and inserted subtrees.
      if(r.dirty.size+m.addedNodes.length+m.removedNodes.length>=256){
        r.dirty.clear()
        r.rebuild=true
        return
      }
      for(const n of m.removedNodes)r.dirty.add(n)
      for(const n of m.addedNodes)r.dirty.add(n)
    }
  }
  function measureReply(r,node){
    if(r.node!==node){
      r.observer?.disconnect()
      r.node=node
      r.rebuild=true
      r.observer=new MutationObserver(records=>queueReply(r,records))
      r.observer.observe(node,{subtree:true,childList:true,characterData:true,attributeFilter:['hidden','aria-hidden']})
    }else queueReply(r,r.observer.takeRecords())
    if(r.rebuild){
      r.dirty.clear()
      r.dirty.add(node)
      r.seen=new WeakMap()
      r.markdown=!!node.querySelector('[class*=MarkdownRoot]')
      r.chars=r.units=r.parts=0
      r.rebuild=false
    }
    for(const root of r.dirty){
      if(r.dirty.has(root.parentNode))continue
      const present=node.contains(root)
      const tree=root.nodeType===3?null:document.createTreeWalker(root,NodeFilter.SHOW_TEXT)
      for(let part=tree?tree.nextNode():root;part;part=tree?.nextNode()){
        const parent=part.parentElement
        const last=r.seen.get(part)
        if(!present||parent.closest(skipReply)||r.markdown&&!parent.closest('[class*=MarkdownRoot]')){
          if(last){
            r.chars-=last.chars
            r.units-=last.units
            r.parts--
            r.seen.delete(part)
          }
          continue
        }
        if(!last&&++r.parts>8192)return false
        r.chars+=part.length-(last?.chars||0)
        if(r.chars>65536)return false
        const units=estimateText(part.data)
        r.units+=units-(last?.units||0)
        r.seen.set(part,{chars:part.length,units})
      }
    }
    r.dirty.clear()
    return true
  }
  function sampleLive(final=false){
    const r=live,now=performance.now()
    if(!r)return
    if(document.hidden||!prefs.enabled||!prefs.speed||selected!==r.thread||
      now-r.grew>4000||now-r.start>3600000)return stopLive()
    if(r.ended&&!final)return
    if(readPage()!==r.thread)return stopLive()
    const node=first('[data-turn-transcript] [data-response-update-item="'+CSS.escape(r.id)+'"]')
    if(!node||node.closest('[data-user-message-bubble],[data-message-author-role=user]')||
      node.dataset.responseUpdateThread&&clean(node.dataset.responseUpdateThread)!==r.thread)return
    const previous=r.chars
    if(!measureReply(r,node))return stopLive()
    if(r.chars>previous){r.grew=now;r.ticks++}
    else if(!final)return
    if(!final&&!r.slow&&r.chars>=4096){
      r.slow=true
      clearInterval(r.timer)
      r.timer=setInterval(sampleLive,1000)
    }
    const elapsed=(r.ended||now)-r.start
    if(r.ticks<2||r.units<2400||elapsed<750)return
    const rate=(r.units/100)*1000/elapsed
    if(rate>1000)return stopLive()
    liveRate=rate
    for(const v of views)v.refreshSpeed()
  }
  function endLive(){
    if(!live||live.ended)return
    const r=live
    r.ended=performance.now()
    // The final DOM commit may follow the usage notification. Keep the
    // notification timestamp so rendering latency is not charged as decoding.
    r.finalTimer=setTimeout(()=>{
      if(live!==r)return
      sampleLive(true)
      // Keep just the estimate while waiting for log confirmation.
      r.observer?.disconnect()
      r.dirty.clear()
      r.observer=r.node=r.seen=null
    },120)
  }
  const replyPhase=phase=>!phase||phase==='final_answer'||phase==='finalAnswer'
  function liveMessage(event){
    const msg=event.data
    if(msg?.type!=='mcp-notification'||msg.hostId!=='local'||!selected||!prefs.enabled||!prefs.speed||document.hidden)return
    if(event.source&&event.source!==window||event.origin&&event.origin!=='null'&&event.origin!==location.origin)return
    const p=msg.params
    if(typeof p?.threadId!=='string'||clean(p.threadId)!==selected)return
    const item=p.item
    if(msg.method==='item/started'){
      if(live&&item?.id===live.id)return
      const wall=Date.now(),now=performance.now()
      const lag=Number.isSafeInteger(p.startedAtMs)?wall-p.startedAtMs:0
      if(lag>2000||lag< -1000||live&&wall-lag<live.wall)return
      stopLive()
      if(item?.type!=='agentMessage'||!replyPhase(item.phase)||
        typeof item.id!=='string'||!item.id||item.id.length>160||readPage()!==selected)return
      live={thread:selected,id:item.id,turn:p.turnId,wall:wall-lag,start:now-Math.max(0,lag),grew:now,
        dirty:new Set(),chars:0,ticks:0,timer:setInterval(sampleLive,500)}
    }else if(live){
      if(msg.method==='turn/started')return stopLive()
      const turn=p.turnId||p.turn?.id
      if(live.turn&&turn&&live.turn!==turn)return
      const completed=msg.method==='item/completed'&&item?.id===live.id
      if(msg.method==='turn/aborted'||msg.method==='turn/failed'||completed&&!replyPhase(item.phase)||
        msg.method==='turn/completed'&&['failed','interrupted','cancelled','canceled'].includes(p.turn?.status))stopLive()
      else if(msg.method==='thread/tokenUsage/updated'||msg.method==='turn/completed'||completed)endLive()
    }
  }
  function hideLive(){if(document.hidden)stopLive()}
  function watchLive(){
    window.addEventListener('message',liveMessage,true)
    document.addEventListener('visibilitychange',hideLive)
  }
  function disposeLive(){
    window.removeEventListener('message',liveMessage,true)
    document.removeEventListener('visibilitychange',hideLive)
    stopLive(false)
  }
