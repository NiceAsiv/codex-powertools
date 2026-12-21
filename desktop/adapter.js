let data=null,detail={},anchor,unmount,selected='',want=false
  const visible=el=>el?.isConnected&&el.getClientRects().length>0
  const first=selector=>[...document.querySelectorAll(selector)].find(visible)
  function readPage(){
    const root=first('[data-codex-composer-root][data-composer-placement="thread"]') || first('[data-codex-composer-root]')
    const selectedRow=first('[data-app-action-sidebar-thread-active=true]')
    const owner=selectedRow?.dataset.appActionSidebarThreadHostId
    if(owner && owner!=='local')return ''
    const local=root?.querySelector('[data-above-composer-conversation-id]')||root
    const value=local?.dataset.aboveComposerConversationId || selectedRow?.dataset.sidebarArchiveThreadId || selectedRow?.dataset.appActionSidebarThreadId || ''
    const id=clean(value)
    if(root?.dataset.composerPlacement==='home' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id))return ''
    return id
  }
  function requestBreakdown(){if(data&&detail.context===undefined)want=true}
  function update(){
    for(const v of views)v.display()
    refreshDashboard()
  }
  function sync(){
    ensureEntry()
    const current=readPage()
    if(current!==selected){
      if(selected)modal?.close()
      for(const v of views)v.close()
      selected=current;data=null;detail={};want=false;update()
    }
    const button=first('[data-composer-navigation-target="reasoning"]') ||
      [...document.querySelectorAll('[data-composer-footer-responsive] button')].find(b=>visible(b) && /GPT|模型|model|Astra/i.test(b.innerText+' '+b.ariaLabel))
    const row=button?.parentElement?.closest('div.flex,[role="toolbar"]') || button?.parentElement
    const item=row&&[...row.children].find(c=>c.contains(button))
    if(!visible(anchor) && anchor?.isConnected && anchor.parentElement===row && !data)return
    if(anchor?.isConnected && anchor.parentElement===row && item?.nextElementSibling===anchor)return
    unmount?.();anchor?.remove();unmount=null;anchor=null
    if(row&&item){
      anchor=document.createElement('span')
      anchor.dataset.powertoolsSlot='model'
      anchor.style.cssText='display:inline-flex;align-items:center;flex:none;pointer-events:auto'
      item.after(anchor)
      unmount=mount({container:anchor})
    }
  }
  function receive(id,revision,stats,groups){
    if(id!==selected||readPage()!==id)return false
    if(!stats){
      data=null;detail={};want=false
    }else{
      const used=stats.usage.total_tokens,w=stats.window
      if(!num(used)||!num(w)||w===0)return false
      data={key:revision,used,w,p:used/w*100,last:stats.usage,series:stats.series}
      const previous=detail.context
      detail={speed:stats}
      if(groups!==undefined){
        detail.context=groups?.total===used?groups:null
        want=false
      }else if(previous?.total===used)detail.context=previous
      if(detail.context===undefined && [...views].some(v=>v.showingContext()))want=true
    }
    update()
    return true
  }
  const interval=setInterval(()=>{if(!document.hidden)sync()},650)
  sync()
  return {
    version:'0.8.2',uiRevision:2,receive,
    probe(){sync();return {id:selected,revision:data?.key,need:want,hidden:document.hidden,sidebar:!!visible(entry),composer:!!visible(anchor)}},
    dispose(){
      clearInterval(interval);modal?.close();entry?.remove();unmount?.();anchor?.remove()
      for(const f of faces)document.fonts.delete(f)
    }
  }
