let data=null,detail={},anchor,unmount,modelElement,selected='',want=false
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
  }
  function sync(){
    ensureEntry()
    const current=readPage()
    if(current!==selected){
      if(selected)modal?.close()
      changeHistoryScope()
      clearDetection()
      for(const v of views)v.close()
      selected=current;data=null;detail={};want=false;update()
    }
    applyExtras()
    const button=first('[data-composer-navigation-target="reasoning"]') ||
      [...document.querySelectorAll('[data-composer-footer-responsive] button')].find(b=>visible(b) && /GPT|模型|model|Astra/i.test(b.innerText+' '+b.ariaLabel))
    const footer=button?.closest('[data-composer-footer-responsive]')
    let row=button?.parentElement?.closest('div.flex,[role="toolbar"]') || button?.parentElement
    let item=row&&[...row.children].find(c=>c.contains(button))
    // Codex wraps both the model and the microphone/send group in display:contents.
    // Stop at the model branch instead of going past the whole right-hand group.
    if(footer)for(let part=button;part&&part!==footer;part=part.parentElement){
      const parent=part.parentElement
      if(parent===footer)break
      const next=part.nextElementSibling===anchor?anchor?.nextElementSibling:part.nextElementSibling
      if(!next||!['contents','flex','inline-flex'].includes(getComputedStyle(parent).display))continue
      if(next.matches('button,[data-composer-navigation-target="send"]')||
        next.querySelector('button,[data-composer-navigation-target="send"]')){
        row=parent;item=part;break
      }
    }
    if(button===modelElement&&anchor?.isConnected && anchor.parentElement===row && item?.nextElementSibling===anchor&&
      (anchor.querySelector('[data-powertools-inline]')||document.querySelector('[data-powertools-line] [data-powertools-inline]')))return
    modelElement=button
    unmount?.();anchor?.remove();unmount=null;anchor=null
    if(row&&item){
      anchor=document.createElement('span')
      anchor.dataset.powertoolsSlot='model'
      anchor.style.cssText='display:inline-flex;align-items:center;flex:none;pointer-events:auto'
      item.after(anchor)
      unmount=mount({container:anchor,model:button})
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
  if(carry&&carry.selected===selected){
    data=carry.data;detail=carry.detail;report=carry.report
    report?.sessions.forEach(s=>{if(!projectIds.has(s.project))projectIds.set(s.project,projectIds.size+1)})
    releaseInfo=carry.releaseInfo;updateCommand=carry.updateCommand
    update()
    if(carry.open)openDashboard(carry.tab,carry.group)
  }
  queueHistory()
  return {
    locale,language:()=>prefs.language,
    snapshot(){
      if(modal&&(editing||modal.querySelector('.import:not([hidden]) textarea')?.value))return false
      return {selected,data,detail,report,releaseInfo,updateCommand,open:!!modal,tab,group}
    },
    version:'0.10.9',uiRevision:10,receive,history:receiveHistory,pricing:receivePricing,updates:receiveUpdate,detection:receiveDetection,
    probe(){
      sync()
      if(prefs.enabled&&!document.hidden&&Date.now()>=nextPricingCheck)requestPricing()
      return {id:selected,report:reportId,known:report?.version,price:priceId,paused:!prefs.enabled,revision:data?.key,need:want,
        locale,detect:detectionProbe(),updates:updateProbe(),footerLimit:prefs.footer?official.limit:0,
        hidden:document.hidden,sidebar:!!visible(entry),composer:!!(visible(anchor)||first('[data-powertools-line]'))}
    },
    dispose(){
      clearDetection();clearInterval(interval);modal?.close();entry?.remove();unmount?.();anchor?.remove();removeExtras()
      for(const f of faces)document.fonts.delete(f)
    }
  }
