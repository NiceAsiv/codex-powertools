  let entry,modal,positionDashboard=()=>{},noticeTimer
  function notice(message){
    const status=modal?.querySelector('[role=status]')
    if(!status)return
    clearTimeout(noticeTimer)
    status.textContent=message
    noticeTimer=setTimeout(()=>status.textContent='',2300)
  }
  async function copyText(text,feedback=notice){
    try{await navigator.clipboard.writeText(text);feedback(tx('已复制'))}catch{feedback(tx('剪贴板不可用'))}
  }
  function navigate(next,kind=''){
    editing=next==='prices'&&priceDrafts.has(priceTier)
    confirmReset=false;changedOnly=false
    clearTimeout(noticeTimer)
    modal.querySelector('[role=status]').textContent=''
    tab=next;query=model=session=sourceFilter=projectFilter='';result=kind;pageNo=0
    if(next!=='settings'&&(!report||report.pending||(['errors','events'].includes(next)&&(!report.version||Date.now()-report.at>10000))))queueHistory()
    paint(true)
  }
  function handleClick(e){
    if(e.target.matches('input[type=checkbox][data-startup]')){
      // Synthetic .click() can still cause a trusted change event in Chromium.
      if(!e.isTrusted){e.preventDefault();return}
      requestStartup(e.target.dataset.startup,e.target.checked?'1':'0')
      return
    }
    const b=e.target.closest('button')
    if(!b)return
    const d=b.dataset
    if('advancedStartup' in d){
      startupExpanded=b.getAttribute('aria-expanded')!=='true'
      return paintStartup()
    }
    if(d.update)return requestUpdate(d.update)
    if(d.detect){if(e.isTrusted)requestDetection(d.detect);return}
    if(d.tier||d.processing){
      const tier=d.tier||d.processing
      if(tierIds.includes(tier)){priceTier=tier;editing=editing||priceDrafts.has(tier)}
      return paint()
    }
    if(d.band){priceBand=d.band;return paint()}
    if('reprice' in d)return requestPricing(true)
    if('editPrices' in d)return togglePriceEditor()
    if('close' in d)return modal.close()
    if('refresh' in d){queueHistory();b.setAttribute('aria-busy','true');if(!report)paint();return}
    if(d.tab||d.go)return navigate(d.tab||d.go)
    if(d.issueView){
      issueView=d.issueView;pageNo=0
      return paint()
    }
    if('clearProject' in d){projectFilter='';pageNo=0;return paint()}
    if('issue' in d){
      if(tab!=='errors')return navigate('errors',d.issue)
      result=d.issue;pageNo=0
      paint()
      modal.querySelector('[data-issue][aria-pressed=true]')?.focus({preventScroll:true})
      return
    }
    if('allIssues' in d){range='all';return navigate('errors')}
    if('alerts' in d||d.source||d.project){
      tab='events';model=session=query='';sourceFilter=d.source||'';pageNo=0
      const project=d.project&&report.sessions.find(s=>projectLabel(s)===d.project)
      projectFilter=project?projectKey(project):''
      result='alerts' in d?'cache':''
      return paint(true)
    }
    if(d.heat)heat=d.heat
    else if(d.projectMetric)projectMetric=d.projectMetric
    else if(d.page){pageNo+=Number(d.page);return paint(true)}
    else if(d.group||'modified' in d||'clearSettings' in d){
      confirmReset=false
      if(d.group){group=d.group;changedOnly=false;query=''}
      if('modified' in d)changedOnly=!changedOnly
      if('clearSettings' in d)query=''
      modal.querySelector('[data-find=settings]').value=query
      return refreshSettings({top:true,focus:'clearSettings' in d?'[data-find=settings]':null})
    }else if(d.color){
      prefs.tint=d.color;confirmReset=false;savePrefs()
      return refreshSettings({focus:`[data-color="${d.color}"]`})
    }else if('enable' in d){
      prefs.enabled=true;savePrefs()
      return refreshSettings({focus:'[data-find=settings]'})
    }else if(d.reset||'cancelReset' in d){
      confirmReset=!!d.reset
      return refreshSettings({focus:confirmReset?'[data-cancel-reset]':'[data-reset]'})
    }else if('confirmReset' in d&&confirmReset||d.default){
      const keys=d.default?[d.default]:groupKeys(group)
      for(const id of keys)prefs[id]=options[id][1]
      confirmReset=false;savePrefs()
      if(saveState==='saved')notice(d.default?tx('已恢复默认值'):tx('已恢复本组默认设置'))
      return refreshSettings({focus:d.default?'[data-modified]':'[data-group="'+group+'"]'})
    }else if(d.copy==='config'){
      const {autoCheck,autoInstall,...display}=prefs
      return copyText(JSON.stringify({version:1,display},null,2))
    }
    else if(d.copy==='error')return copyText(b.closest('tr').innerText.trim())
    else if('import' in d){
      const form=modal.querySelector('.import')
      importOpen=form.hidden;form.hidden=!importOpen
      b.setAttribute('aria-expanded',String(importOpen))
      if(!form.hidden)form.querySelector('textarea').focus()
      return
    }else if('apply' in d){
      try{
        const obj=JSON.parse(modal.querySelector('textarea').value)
        if(obj.version!==1||typeof obj.display?.enabled!=='boolean')throw Error()
        const {autoCheck,autoInstall}=prefs
        prefs={...parseOptions(obj.display),autoCheck,autoInstall};savePrefs()
        if(saveState==='saved'){
          importOpen=false;importDraft=''
          notice(tx('已应用配置，保留本机更新设置'))
        }
        confirmReset=false
        return refreshSettings({focus:'[data-import]'})
      }catch{return notice(tx('请粘贴 PowerTools 导出的配置'))}
    }else return
    paint()
  }
  function handleInput({target:el}){
    if(el.matches('[data-rate]'))return rememberPrice(el)
    if(el.matches('.import textarea'))importDraft=el.value
    if(el.dataset.find){
      query=el.value;pageNo=0
      if(el.dataset.find==='settings'){
        confirmReset=false
        startupExpanded=/强制|强退|高级|冲突|force|advanced|conflict/i.test(query)
        refreshSettings({top:true})
      }
      else modal.querySelector('[data-results]').innerHTML=eventRows()
    }
    if(el.type==='range'||el.type==='color'){
      const id=el.dataset.pref
      prefs[id]=el.type==='range'?el.valueAsNumber:el.value
      if(el.type==='range'){
        el.nextElementSibling.textContent=el.value+'%'
        el.setAttribute('aria-valuetext',el.value+'%')
      }
      applyExtras(true)
      for(const v of views)v.display()
      const preview=modal.querySelector('[data-preview]')
      if(preview)preview.innerHTML=previewOptions()
    }
  }
  function handleChange({target:el}){
    if(el.dataset.startup)return
    const id=el.dataset.pref
    if(Object.hasOwn(options,id)){
      if(id==='fx'){
        if(!el.validity.valid){
          el.value=prefs.fx||''
          return notice(tx('汇率需在 0.0001 到 10000 之间'))
        }
        prefs.fx=el.value?el.valueAsNumber:0
      }else prefs[id]=el.type==='checkbox'?el.checked:el.type==='range'?el.valueAsNumber:el.value
      savePrefs()
      if(confirmReset||changedOnly&&!modified(id)||['currency','bubble','enabled','context','warn','popoverTools','outline'].includes(id)){
        confirmReset=false
        return refreshSettings({focus:`[data-picker="${id}"],input[data-pref="${id}"]`})
      }
      if(id==='tint')for(const swatch of modal.querySelectorAll('[data-color]')){
        const active=swatch.dataset.color===prefs.tint
        swatch.setAttribute('aria-pressed',String(active))
        swatch.innerHTML=active?ico('check'):''
      }
      const count=modal.querySelector('[data-source-count]')
      if(count)count.textContent=enabledCount()+' / '+extraSources.length
      const preview=modal.querySelector('[data-preview]')
      if(preview)preview.innerHTML=previewOptions()
      syncSettings()
      return
    }
    switch(el.dataset.filter){
      case 'range':range=el.value;break
      case 'from':from=el.value;break
      case 'until':until=el.value;break
      case 'model':model=el.value;break
      case 'session':session=el.value;break
      case 'source':sourceFilter=el.value;break
      case 'result':result=el.value;break
      default:return
    }
    pageNo=0
    paint()
  }
  function openDashboard(firstTab='overview',firstGroup='general',state){
    if(modal?.open){modal.close();return}
    startupExpanded=false
    for(const v of views)v.close()
    const box=modal=document.createElement('section')
    box.lang=locale
    box.className='workspace'
    box.setAttribute('role','region')
    box.setAttribute('aria-label','PowerTools')
    box.dataset.codexPowertools='dashboard'
    const shell=document.createElement('div'),shadow=shell.attachShadow({mode:'open'})
    shell.dataset.powertoolsShell='true'
    shell.style.cssText='display:block;position:fixed;inset:0;z-index:65;pointer-events:none'
    shadow.innerHTML=`<style>${style}</style>`
    shadow.append(box)
    box.innerHTML=`<header><div class="brand"><i>${ico('sliders-horizontal')}</i>PowerTools</div>
      <nav aria-label="PowerTools">${Object.entries(tabs).map(([id,label])=>`<button type="button" data-tab="${id}">${label}</button>`).join('')}</nav>
      <div class="actions">${button(tx('刷新用量'),'arrow-clockwise','refresh')}${button(tx('返回对话 (Esc)'),'x','close')}</div></header>
      <article></article><div role="status"></div>`
    box.onclick=handleClick
    box.oninput=handleInput
    box.onchange=handleChange
    box.onfocusout=e=>{if(queuedPaint&&e.target.type==='date')queueMicrotask(()=>{if(queuedPaint)repaintWhenIdle()})}
    box.onsubmit=e=>{e.preventDefault();if(e.target.matches('[data-prices]'))savePrices(e.target)}
    let dateKey=localDay(new Date()),previousTick=Date.now()
    const refreshTimer=setInterval(()=>{
      if(document.hidden||!prefs.enabled||['settings','prices'].includes(tab))return
      const day=localDay(new Date()),now=Date.now()
      const expired=report?.quota?.windows.some(w=>w.reset>previousTick&&w.reset<=now)||
        latestQuota()?.windows.some(w=>w.reset>previousTick&&w.reset<=now)
      if(prefs.refresh)queueHistory()
      else if(report&&(day!==dateKey||expired||range==='day'))repaintWhenIdle()
      dateKey=day;previousTick=now
    },60000)
    const events=new AbortController(), {signal}=events
    document.addEventListener('visibilitychange',()=>{
      if(box.open&&!document.hidden&&!['settings','prices'].includes(tab)&&prefs.enabled){
        if(report?.pending||prefs.refresh||!report||Date.now()-report.at>10000)queueHistory()
        repaintWhenIdle()
      }
    },{signal})
    const restore=document.activeElement
    let prev=''
    positionDashboard=()=>{
      const sidebar=entry?.closest('[data-app-shell-sidebar],aside,[data-sidebar-root]')||entry?.closest('[data-sidebar-nav-list]')||entry
      const rect=sidebar?.getBoundingClientRect()
      const edge=rect?.right||0
      const left=edge>70&&edge<innerWidth*.52&&innerWidth-edge>390?Math.ceil(edge):0
      const bar=document.querySelector('[data-app-shell-titlebar-content],[data-app-shell-titlebar]')
      const top=Math.round(Math.max(0,Math.min(78,bar?.getBoundingClientRect().bottom || 40)))
      const dark=prefs.theme==='dark'||prefs.theme==='auto'&&codexDark()
      shell.toggleAttribute('system',prefs.font==='system')
      const pos=[left,top,dark].join(':')
      if(pos!==prev){
        box.style.left=left+'px';box.style.top=top+'px'
        shell.toggleAttribute('dark',dark);prev=pos
      }
    }
    box.close=()=>{
      if(!box.open)return
      box.open=false; clearTimeout(historyTimer);events.abort();observer.disconnect();shell.remove()
      entry?.removeAttribute('aria-current')
      if(modal===box){clearInterval(refreshTimer);clearTimeout(noticeTimer);closePicker();queuedPaint=false;editing=false;modal=null;query='';positionDashboard=()=>{}}
      restoreSettings()
      if(restore?.isConnected)restore.focus({preventScroll:true})
    }
    const observer=new ResizeObserver(positionDashboard)
    if(entry)observer.observe(entry.closest('[data-sidebar-nav-list]')||entry)
    document.addEventListener('keydown',e=>{
      if(e.isComposing||e.keyCode===229)return
      if(tab==='settings'&&!picker&&(e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey&&e.key.toLowerCase()==='f'){
        e.preventDefault();e.stopPropagation()
        const input=box.querySelector('[data-find=settings]')
        input.focus();input.select();return
      }
      if(e.key==='Escape'){
        e.preventDefault();e.stopPropagation()
        if(picker)closePicker(true)
        else if(confirmReset)box.querySelector('[data-cancel-reset]').click()
        else if(tab==='settings'&&query)box.querySelector('[data-clear-settings]').click()
        else box.close()
      }
    },{capture:true,signal})
    document.addEventListener('pointerdown',e=>{
      if(!e.composedPath().includes(shell)&&!e.composedPath().includes(entry)&&!e.composedPath().includes(quick))box.close()
    },{capture:true,signal})
    window.addEventListener('resize',positionDashboard,{signal})
    window.addEventListener('popstate',()=>box.close(),{signal})
    document.body.append(shell)
    group=firstGroup;range=prefs.range;heat=projectMetric='total'
    box.open=true
    if(firstTab!=='settings')queueHistory()
    entry?.setAttribute('aria-current','page')
    positionDashboard()
    navigate(prefs.enabled?firstTab:'settings')
    if(state){
      restoreSettings(state)
      if(tab==='settings')paint(true)
    }
    box.querySelector('nav .selected').focus({preventScroll:true})
  }
  function ensureEntry(){
    if(entry?.isConnected){positionDashboard();return}
    const selector='[data-sidebar-destination="builtin:skills"],[data-sidebar-destination="builtin:plugins"]'
    const seed=document.querySelector(selector)||[...document.querySelectorAll('aside button,nav button,[data-app-shell-sidebar] button')].find(b=>/^(Plugins|插件)$/.test((b.textContent||b.ariaLabel||'').trim()))
    const nav=seed?.closest('[data-sidebar-nav-list]')||document.querySelector('[data-sidebar-nav-list]')||seed?.parentElement
    if(!nav)return
    const base=seed||nav.querySelector(selector)||nav.querySelector('button, a')
    if(!base || nav.querySelector('[data-powertools-entry],#pt-entry'))return
    entry=document.createElement('button')
    entry.type='button';entry.dataset.powertoolsEntry='true'
    // Use the native row as a placement anchor only. Its current hover or
    // selection classes are a snapshot and won't clear on this button.
    entry.className='sidebar-item relative shrink-0 overflow-hidden py-row-y text-default '+
      'hover:bg-secondary-ghost-hover aria-[current=page]:bg-secondary-ghost-hover '+
      'focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-[-2px]'
    entry.setAttribute('aria-label','PowerTools');entry.title='PowerTools'
    entry.style.cssText='display:flex;align-items:center;gap:9px;padding-inline:9px;width:100%;height:var(--nav-item-height,32px);font:500 14px/20px "PowerTools Inter","PingFang SC","PowerTools Noto SC","Noto Sans SC",sans-serif;font-synthesis:none;text-align:left;border-radius:10px;cursor:pointer;-webkit-app-region:no-drag'
    entry.innerHTML=ico('sliders-horizontal')+'<span>PowerTools</span>'
    entry.querySelector('svg').style.cssText='width:17px;height:17px;flex:none'
    entry.onclick=e=>{e.preventDefault();e.stopPropagation();openDashboard()}
    base.after(entry)
    if(modal?.open)entry.setAttribute('aria-current','page')
  }
