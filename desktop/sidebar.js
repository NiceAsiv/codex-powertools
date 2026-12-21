// Sidebar placement follows ui/panel.js in citizenll/codex-powertools (MIT).
  const key='codex-powertools.display.v1'
  let prefs={context:true,speed:true}
  try{
    const saved=JSON.parse(localStorage.getItem(key)||'{}')
    prefs={context:saved.context!==false,speed:saved.speed!==false}
  }catch{}
  const views=new Set()
  let entry,modal,tab='overview',drawn='',positionDashboard=()=>{}
  function refreshDashboard(force=false){
    if(!modal?.open)return
    const d=data
    const info=detail
    const target=modal.querySelector('article')
    const signature=tab==='settings'?'settings':JSON.stringify([tab,d?.key,info, prefs])
    if(!force && signature===drawn)return
    drawn=signature
    const scroll=force?0:target.scrollTop
    const keep=force?[]:[...target.querySelectorAll('details[open]')].map(el=>el.dataset.group)
    const tabs={overview:'用量概览',context:'上下文明细',speed:'会话统计',settings:'显示设置'}
    modal.querySelectorAll('nav button').forEach(b=>{
      b.classList.toggle('selected',b.dataset.tab===tab)
      b.setAttribute('aria-current',b.dataset.tab===tab?'page':'false')
    })
    const heading=`<div class="spaced page-title"><b>${tabs[tab]}</b><small>${tab==='settings'?'仅保存在本机':d?'当前会话':'暂无记录'}</small></div>`
    if(tab==='settings'){
      target.innerHTML=heading+`<div class="card settings">${['context','speed'].map((name,i)=>`<label class="row"><span class="name">${ico(i?'gauge':'stack')}${i?'生成速度':'上下文占用'}</span><input type="checkbox" data-pref="${name}" ${prefs[name]?'checked':''}></label>`).join('')}</div>
        <div class="card about"><div class="spaced"><b>Codex PowerTools</b><span class="sub">v0.8.3</span></div><p>把鼠标移到模型旁的数字上查看明细。单击固定，再按 Esc 收起。</p><p class="sub">速度按请求间隔估算。上下文分类使用本地分词器，合计以会话日志为准。</p></div>`
    }else if(!d){
      target.innerHTML=heading+`<div class="card about">${ico('info')}<b>等待本地会话用量</b><p>打开已有对话，或等模型完成一次请求。收到日志后这里会自动更新。</p></div>`
    }else{
      const context=tab!=='speed',speed=tab!=='context'
      target.innerHTML=heading+`<div class="columns ${tab==='overview'?'both':''}">
        ${context?`<div><div class="title">${ico('stack')}上下文窗口</div>${contextView(d,info.context,info.context===undefined)}</div>`:''}
        ${speed?`<div><div class="title">${ico('chart-line')}生成表现</div>${speedView(d,info.speed,info.speed===undefined)}</div>`:''}
      </div>`
      if(speed)bindPlot(target,info.speed?.series||d.series)
      if(context)requestBreakdown()

      for(const el of target.querySelectorAll('details'))el.open=keep.includes(el.dataset.group)
    }
    target.scrollTop=scroll
  }
  function openDashboard(){
    if(modal?.open){modal.close();return}
    for(const v of views)v.close()
    const box=modal=document.createElement('section')
    box.className='workspace'
    box.setAttribute('role','region')
    box.setAttribute('aria-label','PowerTools')
    box.dataset.codexPowertools='dashboard'
    const shell=document.createElement('div'),shadow=shell.attachShadow({mode:'open'})
    shell.dataset.powertoolsShell='true'
    shell.style.cssText='display:block;position:fixed;inset:0;z-index:65;pointer-events:none'
    shadow.innerHTML=`<style>${style}</style>`
    shadow.append(box)
    box.innerHTML=`
    <header class="spaced"><div class="title">${ico('sliders-horizontal')}PowerTools</div>
    <button type="button" class="icon" title="返回对话 (Esc)" aria-label="返回对话">${ico('x')}</button></header>
    <main><nav>${[['overview','squares-four','用量概览'],['context','stack','上下文明细'],['speed','chart-line','会话统计'],['settings','gear-six','显示设置']].map(([id,name,label])=>`<button type="button" data-tab="${id}">${ico(name)}<span>${label}</span></button>`).join('')}</nav>
    <article></article></main>`
    for(const b of box.querySelectorAll('nav button')){b.title=b.textContent;b.setAttribute('aria-label',b.textContent)}
    shadow.querySelector('header button').onclick=()=>box.close()
    shadow.querySelector('nav').onclick=e=>{
      const next=e.target.closest('[data-tab]')?.dataset.tab
      if(next){tab=next;refreshDashboard(true)}
    }
    shadow.querySelector('article').onchange=e=>{
      const prop=e.target.dataset.pref
      if(!['context','speed'].includes(prop))return
      prefs[prop]=e.target.checked
      try{localStorage.setItem(key,JSON.stringify(prefs))}catch{}
      for(const v of views)v.display()
    }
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
      const dark=!!c&&c[0]+c[1]+c[2]>495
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
      if(modal===box){modal=null;drawn='';positionDashboard=()=>{}}
      if(restore?.isConnected)restore.focus({preventScroll:true})
    }
    const observer=new ResizeObserver(positionDashboard)
    if(entry)observer.observe(entry.closest('[data-sidebar-nav-list]')||entry)
    document.addEventListener('keydown',e=>{
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();box.close()}
    },{capture:true,signal})
    document.addEventListener('pointerdown',e=>{
      if(!e.composedPath().includes(shell)&&!e.composedPath().includes(entry))box.close()
    },{capture:true,signal})
    window.addEventListener('resize',positionDashboard,{signal})
    window.addEventListener('popstate',()=>box.close(),{signal})
    document.body.append(shell)
    tab='overview'
    box.open=true
    entry?.setAttribute('aria-current','page')
    positionDashboard()
    refreshDashboard(true)
    box.querySelector('nav button').focus({preventScroll:true})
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
