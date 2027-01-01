let data=null,detail={},anchor,unmount,modelElement,selected='',want=false
  const visible=el=>el?.isConnected&&el.getClientRects().length>0
  const first=selector=>[...document.querySelectorAll(selector)].find(visible)
  function codexDark(){
    // Local button colors change with hover, selection and accent. Read the
    // app's resolved theme even when it differs from the Windows preference.
    const root=document.documentElement
    for(const node of [root,document.body]){
      const mode=node?.dataset.theme
      if(mode==='dark'||mode==='light')return mode==='dark'
      if(node?.classList.contains('dark'))return true
      if(node?.classList.contains('light'))return false
    }
    const css=getComputedStyle(document.body||root)
    const scheme=css.colorScheme.replace(/\bonly\b/,'').trim()
    if(scheme==='dark'||scheme==='light')return scheme==='dark'
    // Older shells may only expose a foreground color. Only RGB uses byte
    // channels; OKLab and OKLCH put lightness in the first component.
    const color=css.color
    const rgb=color.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)/)
    if(rgb)return Number(rgb[1])+Number(rgb[2])+Number(rgb[3])>495
    const lightness=color.match(/^okl(?:ab|ch)\(([\d.]+)(%?)/)
    if(lightness)return Number(lightness[1])>(lightness[2]?65:0.65)
    return matchMedia('(prefers-color-scheme: dark)').matches
  }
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
  const contextOpen=()=>[...views].some(view=>view.showingContext())
  function requestBreakdown(){if(data&&detail.context===undefined)want=true}
  function update(){
    for(const v of views)v.display()
  }
  function sync(){
    ensureEntry()
    const current=readPage()
    if(current!==selected){
      stopLive(false)
      const preloading=!selected&&!report&&reportId
      if(selected)modal?.close()
      changeHistoryScope()
      clearDetection()
      for(const v of views)v.close()
      selected=current;data=null;detail={};want=false;update()
      if(preloading)queueHistory()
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
      const before=detail,open=contextOpen()
      // Only the completed body series is authoritative. A usage record
      // alone can arrive before task_complete, even in the same append.
      if(live&&(stats.lastTurnEnd>=live.wall||stats.body?.series.at(-1)?.t>=live.wall))stopLive(false)
      const compatible=data?.w===w&&before.speed?.compact===stats.compact&&before.speed?.model===stats.model
      const same=compatible&&data.used===used&&before.speed.steps===stats.steps
      data={key:revision,used,w,p:used/w*100,last:stats.usage}
      detail={speed:stats}
      // Hold one coherent frame during an update. Never pair old category
      // counts with a new denominator or carry them past a compaction.
      if(groups?.total===used&&groups.categories?.length){
        detail.context=groups
        detail.frame={data,groups}
      }else if(groups===undefined&&same){
        detail.context=before.context
        detail.frame=before.context?{data,groups:before.context}:before.frame
        detail.retried=before.retried
      }else if(compatible&&open&&before.frame&&(!before.retried||groups===undefined)){
        detail.frame=before.frame
        detail.retried=groups!==undefined
      }else if(groups!==undefined)detail.context=null
      want=open&&detail.context===undefined
    }
    update()
    return true
  }
  // The shell, navigation and composer can mount in separate React commits.
  // Watch only added targets during startup; normal navigation keeps the slow timer.
  let bootObserver,bootFrame,bootTimeout
  function stopBootWatch(){
    bootObserver?.disconnect();bootObserver=null
    cancelAnimationFrame(bootFrame);clearTimeout(bootTimeout)
    bootFrame=0
  }
  function syncShell(){
    sync()
    if(bootObserver&&entry?.isConnected&&anchor?.isConnected)stopBootWatch()
  }
  const interval=setInterval(()=>{if(!document.hidden)syncShell()},650)
  // One observer for both surfaces, including pages without a composer.
  const themeObserver=new MutationObserver(()=>{
    positionDashboard()
    for(const view of views)view.size()
  })
  const themeAttrs={attributeFilter:['class','data-theme','style']}
  themeObserver.observe(document.documentElement,themeAttrs)
  if(document.body)themeObserver.observe(document.body,themeAttrs)
  sync()
  watchLive()
  if(!entry?.isConnected||!anchor?.isConnected){
    const targets='[data-sidebar-nav-list],[data-sidebar-destination],[data-sidebar-nav-list] button,[data-sidebar-nav-list] a,[data-composer-navigation-target="reasoning"],[data-composer-footer-responsive],[data-composer-footer-responsive] button'
    bootObserver=new MutationObserver(records=>{
      if(bootFrame||document.hidden)return
      for(const record of records)for(const node of record.addedNodes){
        if(node.nodeType!==1||(!node.matches(targets)&&!node.querySelector(targets)))continue
        bootFrame=requestAnimationFrame(()=>{
          bootFrame=0
          if(!document.hidden)syncShell()
        })
        return
      }
    })
    bootObserver.observe(document,{childList:true,subtree:true})
    bootTimeout=setTimeout(stopBootWatch,10000)
  }
  if(carry&&carry.selected===selected){
    data=carry.data;detail=carry.detail;report=carry.report
    if(report)indexProjects(report.sessions)
    releaseInfo=carry.releaseInfo;updateCommand=carry.updateCommand
    update()
    if(carry.open)openDashboard(carry.tab,carry.group,carry.settings)
  }
  queueHistory()
  return {
    locale,language:()=>prefs.language,
    snapshot(){
      if(modal&&editing)return false
      return {selected,data,detail,report,releaseInfo,updateCommand,open:!!modal,tab,group,settings:settingsState()}
    },
    version:'__PT_VERSION__',uiRevision:29,receive,history:receiveHistory,pricing:receivePricing,updates:receiveUpdate,detection:receiveDetection,receiveStartup,paintStartup,
    probe(){
      syncShell()
      if(prefs.enabled&&!document.hidden&&Date.now()>=nextPricingCheck)requestPricing()
      const reading=contextOpen()
      return {id:selected,report:decoding===reportId?0:reportId,known:report?.version,price:priceId,paused:!prefs.enabled,revision:data?.key,need:want&&reading,contextOpen:reading,
        locale,startup:startupProbe(),detect:detectionProbe(),updates:updateProbe(),footerLimit:prefs.footer?official.limit:0,
        historyOpen:!!modal?.open&&!['settings','prices'].includes(tab),
        hidden:document.hidden,sidebar:!!visible(entry),composer:!!(visible(anchor)||first('[data-powertools-line]'))}
    },
    dispose(){
      disposeLive();stopBootWatch();themeObserver.disconnect()
      clearDetection();clearInterval(interval);modal?.close();entry?.remove();unmount?.();anchor?.remove();removeExtras()
      for(const f of faces)document.fonts.delete(f)
    }
  }
