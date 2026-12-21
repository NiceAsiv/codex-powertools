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
  function navigate(next){
    editing=false
    clearTimeout(noticeTimer)
    modal.querySelector('[role=status]').textContent=''
    tab=next;query=model=session=result=sourceFilter='';pageNo=0
    if(!report&&next!=='settings')queueHistory()
    paint(true)
  }
  function handleClick(e){
    const b=e.target.closest('button')
    if(!b)return
    const d=b.dataset
    if(d.update)return requestUpdate(d.update)
    if(d.detect){if(e.isTrusted)requestDetection(d.detect);return}
    if(d.tier||d.processing){
      const tier=d.tier||d.processing
      if(!editing&&tierIds.includes(tier))priceTier=tier
      return paint()
    }
    if(d.band){priceBand=d.band;return paint()}
    if('reprice' in d)return requestPricing(true)
    if('editPrices' in d){editing=!editing;return paint(true)}
    if('close' in d)return modal.close()
    if('refresh' in d){queueHistory();b.setAttribute('aria-busy','true');if(!report)paint();return}
    if(d.tab||d.go)return navigate(d.tab||d.go)
    if('alerts' in d||d.source||d.project){
      tab='events';model=session='';query=d.project||'';sourceFilter=d.source||'';pageNo=0
      result='alerts' in d?'cache':''
      return paint(true)
    }
    if(d.heat)heat=d.heat
    else if(d.projectMetric)projectMetric=d.projectMetric
    else if(d.page){pageNo+=Number(d.page);return paint(true)}
    else if(d.group){group=d.group;query='';return paint(true)}
    else if(d.color){prefs.tint=d.color;savePrefs()}
    else if(d.reset){
      for(const [id,[g,defaultValue]] of Object.entries(options))if(g===d.reset)prefs[id]=defaultValue
      savePrefs();notice(tx('已恢复本组默认设置'))
    }else if(d.copy==='config'){
      const {autoCheck,autoInstall,...display}=prefs
      return copyText(JSON.stringify({version:1,display},null,2))
    }
    else if(d.copy==='error')return copyText(b.closest('tr').innerText.trim())
    else if('import' in d){
      const form=modal.querySelector('.import')
      form.hidden=!form.hidden
      if(!form.hidden)form.querySelector('textarea').focus()
      return
    }else if('apply' in d){
      try{
        const obj=JSON.parse(modal.querySelector('textarea').value)
        if(obj.version!==1||typeof obj.display?.enabled!=='boolean')throw Error()
        const {autoCheck,autoInstall}=prefs
        prefs={...parseOptions(obj.display),autoCheck,autoInstall};savePrefs();notice(tx('已应用配置，保留本机更新设置'))
      }catch{return notice(tx('请粘贴 PowerTools 导出的配置'))}
    }else return
    paint()
  }
  function handleInput({target:el}){
    if(el.dataset.find){
      query=el.value;pageNo=0
      if(el.dataset.find==='settings'){
        const rows=modal.querySelector('[data-settings]')
        rows.innerHTML=settingRows()
        enhanceMenus(rows)
      }
      else modal.querySelector('[data-results]').innerHTML=eventRows()
    }
    if(el.type==='range'||el.type==='color'){
      const id=el.dataset.pref
      prefs[id]=el.type==='range'?el.valueAsNumber:el.value
      if(el.type==='range')el.nextElementSibling.textContent=el.value+'%'
      applyExtras(true)
      for(const v of views)v.display()
      const preview=modal.querySelector('[data-preview]')
      if(preview)preview.innerHTML=previewOptions()
    }
  }
  function handleChange({target:el}){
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
      const count=modal.querySelector('[data-source-count]')
      if(count)count.textContent=enabledCount()+' / '+extraSources.length
      const preview=modal.querySelector('[data-preview]')
      if(preview)preview.innerHTML=previewOptions()
      if(id==='tint'||id==='currency')paint()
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
  function openDashboard(firstTab='overview',firstGroup='general'){
    if(modal?.open){modal.close();return}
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
    const refreshTimer=setInterval(()=>{
      if(prefs.refresh&&!document.hidden&&!['settings','prices'].includes(tab))queueHistory()
    },60000)
    const events=new AbortController(), {signal}=events
    const restore=document.activeElement
    let prev=''
    positionDashboard=()=>{
      const sidebar=entry?.closest('[data-app-shell-sidebar],aside,[data-sidebar-root]')||entry?.closest('[data-sidebar-nav-list]')||entry
      const rect=sidebar?.getBoundingClientRect()
      const edge=rect?.right||0
      const left=edge>70&&edge<innerWidth*.52&&innerWidth-edge>390?Math.ceil(edge):0
      const bar=document.querySelector('[data-app-shell-titlebar-content],[data-app-shell-titlebar]')
      const top=Math.round(Math.max(0,Math.min(78,bar?.getBoundingClientRect().bottom || 40)))
      const c=getComputedStyle(entry||document.body).color.match(/[\d.]+/g)?.map(Number)
      const dark=prefs.theme==='dark'||prefs.theme==='auto'&&!!c&&c[0]+c[1]+c[2]>495
      shell.toggleAttribute('system',prefs.font==='system')
      const pos=[left,top,dark].join(':')
      if(pos!==prev){
        box.style.left=left+'px';box.style.top=top+'px'
        shell.toggleAttribute('dark',dark);prev=pos
      }
    }
    box.close=()=>{
      if(!box.open)return
      box.open=false; events.abort();observer.disconnect();shell.remove()
      entry?.removeAttribute('aria-current')
      if(modal===box){clearInterval(refreshTimer);clearTimeout(noticeTimer);closePicker();queuedPaint=false;editing=false;modal=null;query='';positionDashboard=()=>{}}
      if(restore?.isConnected)restore.focus({preventScroll:true})
    }
    const observer=new ResizeObserver(positionDashboard)
    if(entry)observer.observe(entry.closest('[data-sidebar-nav-list]')||entry)
    document.addEventListener('keydown',e=>{
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();if(picker)closePicker(true);else box.close()}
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
    entry.type='button';entry.className=base.className;entry.dataset.powertoolsEntry='true'
    entry.setAttribute('aria-label','PowerTools');entry.title='PowerTools'
    entry.style.cssText='display:flex;align-items:center;gap:9px;padding-inline:9px;width:100%;height:var(--nav-item-height,32px);font:500 14px/20px "PowerTools Inter","PingFang SC","PowerTools Noto SC","Noto Sans SC",sans-serif;font-synthesis:none;color:inherit;text-align:left;border-radius:10px;cursor:pointer;-webkit-app-region:no-drag'
    entry.innerHTML=ico('sliders-horizontal')+'<span>PowerTools</span>'
    entry.querySelector('svg').style.cssText='width:17px;height:17px;flex:none'
    entry.onclick=e=>{e.preventDefault();e.stopPropagation();openDashboard()}
    base.after(entry)
    if(modal?.open)entry.setAttribute('aria-current','page')
  }
