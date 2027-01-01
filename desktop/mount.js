function mount({container,model}){
    const host=document.createElement('span')
    host.dataset.powertoolsInline='2'
    host.hidden=true
    const root=host.attachShadow({mode:'open'})
    root.innerHTML=`<style>${style}</style>
    <button type="button" class="chip context" aria-label="${tx('上下文窗口')}" aria-expanded="false"><span></span></button>
    <button type="button" class="chip speed" aria-label="${tx('会话统计')}" aria-expanded="false">${ico('gauge')}<span></span></button>
    <button type="button" class="chip allowance" aria-label="${tx('剩余额度')}" hidden></button>
    <section popover="manual" role="dialog" aria-label="${tx('用量明细')}">
      <div class="head"><div class="title"></div><div class="tools">
        <button type="button" class="icon pin" aria-label="${tx('固定面板')}" title="${tx('固定面板')}">${ico('push-pin')}</button>
        <button type="button" class="icon close" aria-label="${tx('关闭')}" title="${tx('关闭')}">${ico('x')}</button>
      </div></div><div class="body"></div>
      <div class="chat-tools" hidden>
        <button data-outline title="${tx('对话目录')}">${ico('list-bullets')}${tx('目录')}</button>
        <button data-id title="${tx('复制会话 ID')}">${ico('copy')}${tx('会话 ID')}</button>
        <button data-resume title="${tx('复制 codex resume 命令')}">${ico('terminal-window')}${tx('续聊')}</button>
        <button data-dashboard title="${tx('打开用量概览')}">${ico('chart-bar')}${tx('概览')}</button>
      </div><div class="outline" hidden></div>
    </section>`
    container.append(host)
    host.lang=locale
    const [context,speed]=root.querySelectorAll('.chip'), buttons=[context,speed]
    const panel=root.querySelector('section'),body=panel.querySelector('.body'),pin=root.querySelector('.pin')
    const outline=panel.querySelector('.outline'),allowance=root.querySelector('.allowance')
    allowance.onclick=e=>{e.preventDefault();e.stopPropagation();openDashboard('quota')}
    panel.querySelector('[data-dashboard]').onclick=()=>openDashboard()
    body.addEventListener('click',e=>{
      if(e.target.closest('[data-open-detection]'))openDashboard('settings','model')
    })
    function chatCopy(el,text){
      const before=el.innerHTML
      el.disabled=true
      void copyText(text,label=>{
        el.textContent=label
        setTimeout(()=>{el.innerHTML=before;el.disabled=false},1300)
      })
    }
    panel.querySelector('[data-id]').onclick=e=>chatCopy(e.currentTarget,selected)
    panel.querySelector('[data-resume]').onclick=e=>chatCopy(e.currentTarget,'codex resume '+selected)
    panel.querySelector('[data-outline]').onclick=()=>{
      if(!outline.hidden){
        outline.hidden=true;outline.replaceChildren();body.hidden=false
        if(active===0)requestBreakdown()
        render(true);return
      }
      pinned=true;render(true)
      const scope=document.querySelector('[data-thread-user-message-navigation-content]')||document.querySelector('main')
      const rail=[...document.querySelectorAll('button[data-thread-user-message-navigation-item-id]')]
      const questions=rail.length?rail:[...scope?.querySelectorAll('[data-user-message-bubble],[data-message-author-role=user]')||[]]
      const headings=[...scope?.querySelectorAll('h1,h2,h3')||[]].filter(h=>!h.closest('pre,[data-user-message-bubble]'))
      const items=[...questions,...headings]
      body.hidden=true;outline.hidden=false;panel.removeAttribute('data-context')
      outline.innerHTML=searchField(tx('搜索提问或标题'),'outline')+'<div class="outline-rows"></div>'
      const list=outline.lastElementChild
      const labels=items.map((el,i)=>{
        const name=(el.ariaLabel||el.title||el.textContent||'').trim().replace(/\s+/g,' ').slice(0,86)
        return i<questions.length?`${i+1}  ${name||tx('提问')}`:name
      })
      const input=outline.querySelector('input')
      input.oninput=()=>{
        const filter=input.value.trim().toLowerCase()
        list.innerHTML=labels.map((label,i)=>label.toLowerCase().includes(filter)?
          `<button data-index="${i}">${ico(i<questions.length?'caret-right':'list-bullets')}${esc(label)}</button>`:'').join('')||`<small>${tx('暂无匹配的提问或标题')}</small>`
      }
      list.onclick=e=>{
        const target=items[e.target.closest('button')?.dataset.index]
        if(!target?.isConnected)return
        close()
        if(rail.includes(target))target.click()
        else target.scrollIntoView({block:'center',behavior:prefs.follow?'smooth':'instant'})
      }
      input.oninput();panel.scrollTop=0;place();input.focus()
    }
    const composer=container.closest('[data-codex-composer-root]')||container.parentElement
    const footer=container.closest('[data-composer-footer-responsive]')||composer
    const controller=new AbortController()
    const {signal}=controller
    let active=-1,pinned=false,showTimer,timer,moveFrame,quotaTimer
    function cancelHover(){clearTimeout(timer);clearTimeout(showTimer)}
    function close(){
      cancelHover()
      outline.hidden=true;outline.replaceChildren();body.hidden=false
      if(panel.matches(':popover-open'))panel.hidePopover()
      active=-1;pinned=false
      for(const b of buttons){b.classList.remove('on');b.setAttribute('aria-expanded','false')}
    }
    function place(){
      if(active<0||!panel.matches(':popover-open'))return
      const b=buttons[active].getBoundingClientRect(),v=window.innerHeight
      const up=b.top-18,down=v-b.bottom-18,above=up>320||up>=down
      const available=Math.max(40,Math.min(above?up:down,Math.max(290,Math.round(v*.58))))
      panel.style.maxHeight=available+'px'
      panel.toggleAttribute('data-short',available<300)
      const w=panel.offsetWidth,h=panel.offsetHeight
      const left=Math.min(window.innerWidth-w-10,Math.max(10,b.left+b.width/2-w/2))
      panel.style.left=Math.round(left)+'px'
      panel.style.top=Math.round(Math.max(8,above?b.top-h-8:b.bottom+8))+'px'
    }
    function later(){
      if(moveFrame||active<0)return
      moveFrame=requestAnimationFrame(()=>{moveFrame=0;place()})
    }
    let separate,latestWidth=-1,measured=''
    function moveInto(target){
      if(host.parentElement===target)return
      if(typeof target.moveBefore==='function' && target.isConnected&&host.isConnected)target.moveBefore(host,null)
      else target.append(host)
      if(active>=0&&!panel.matches(':popover-open'))panel.showPopover()
    }
    function mode(value){
      host.toggleAttribute('compact',value==='compact')
      host.toggleAttribute('short',value==='short')
      host.toggleAttribute('separate',value==='separate')
    }
    function fits(){
      const edge=footer.getBoundingClientRect(),b=host.getBoundingClientRect(),m=model?.getBoundingClientRect()
      if(!m?.width||!b.width||b.left<m.right-1||b.right>edge.right+1||b.top>m.bottom||b.bottom<m.top)return false
      // Test the measured native controls. A display:contents wrapper has an empty box.
      for(const ctl of footer.querySelectorAll('button,[data-composer-navigation-target],.send')){
        if(ctl===model||ctl.contains(host)||ctl.contains(model)||model.contains(ctl))continue
        const r=ctl.getBoundingClientRect()
        if(!r.width||r.bottom<=m.top||r.top>=m.bottom)continue
        if(r.right>edge.right+1||r.left<edge.left-1)return false
        if(r.left<b.right-1&&r.right>b.left+1)return false
      }
      return true
    }
    function size(){
      if(!footer||!host.isConnected)return
      const width=footer.getBoundingClientRect().width
      host.toggleAttribute('dark',codexDark())
      const signature=[width,model?.offsetWidth,context.hidden,speed.hidden,host.hidden,
        context.textContent.length,speed.textContent.length,prefs.style,prefs.iconsOnly,allowance.hidden,allowance.childElementCount,devicePixelRatio].join(':')
      if(signature===measured&&(!separate||separate.isConnected)){later();return}
      measured=signature;latestWidth=width
      container.style.display='inline-flex'
      moveInto(container)
      separate?.remove();separate=null
      mode('full')
      if(host.hidden||width<=0)return
      for(const candidate of ['full','compact','short']){
        mode(candidate)
        if(fits()){later();return}
      }
      // Preserve both values on very small panes. Never shrink the native send button.
      separate=document.createElement('span')
      separate.dataset.powertoolsLine='true'
      separate.style.cssText='display:flex;grid-column:1/-1;align-items:center;justify-content:center;flex:none;min-width:0;padding:2px 0;pointer-events:auto'
      if(getComputedStyle(footer).display.includes('grid'))footer.append(separate)
      else footer.after(separate)
      container.style.display='none'
      mode('separate')
      moveInto(separate)
      later()
    }
    let halo,positioned
    function clearHalo(){
      halo?.remove()
      if(positioned?.style.position==='relative')positioned.style.removeProperty('position')
      halo=positioned=null
    }
    function paintHalo(w){
      const surface=w&&model.closest('[data-composer-surface-variant],[data-composer-surface]')
      if(!surface||halo?.parentElement!==surface)clearHalo()
      if(!surface)return
      if(!halo){
        const css=getComputedStyle(surface)
        if(css.display==='contents')return
        if(css.position==='static'){
          if(surface.style.position)return
          positioned=surface
          surface.style.position='relative'
        }
        halo=document.createElementNS('http://www.w3.org/2000/svg','svg')
        halo.setAttribute('aria-hidden','true')
        halo.setAttribute('data-pt-halo','')
        halo.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:1;overflow:visible'
        const rect=document.createElementNS(halo.namespaceURI,'rect')
        rect.setAttribute('pathLength','100')
        rect.style.cssText='x:1px;y:1px;width:calc(100% - 2px);height:calc(100% - 2px);fill:none;stroke-width:2px;stroke-linecap:round'
        rect.style.rx=css.borderTopLeftRadius
        halo.append(rect)
        surface.append(halo)
      }
      const remaining=100-w.used
      const arc=halo.firstElementChild
      arc.setAttribute('stroke-dasharray',remaining+' 100')
      arc.setAttribute('stroke',remaining>=50?'#31966b':remaining>=20?'#cc8b24':'#df5b56')
    }
    function paintSpeed(){
      const approx=num(liveRate)
      const s=approx?liveRate:detail.speed?.body?.series.at(-1)?.speed
      const label=approx?tx('正文速度估算'):tx('最近正文速度')
      speed.toggleAttribute('data-estimated',approx)
      speed.querySelector('span').innerHTML=(approx?'≈':'')+dec(s)+'<span class="unit"> tok/s</span>'
      speed.setAttribute('aria-label',tx('会话统计')+' · '+(num(s)?label+' '+dec(s)+' tok/s':tx('暂无可靠的正文样本')))
    }
    function refreshSpeed(){
      if(!data)return display()
      paintSpeed();size()
    }
    function chips(){
      const p=data?.p
      const ring=Ring({percent:p})
      ring.style.transform='rotate(-90deg)'
      context.querySelector('svg')?.remove()
      context.prepend(ring)
      context.style.color=contextColor(p)
      host.toggleAttribute('gray',prefs.style==='gray')
      host.toggleAttribute('symbols',prefs.iconsOnly)
      const available=(detail.speed?.quota?.windows||[]).filter(usable).sort((a,b)=>b.used-a.used)
      const match=key=>w=>key==='week'?w.min===10080:key==='hour'?w.min===300:key!=='off'
      const windows=available.filter(match(prefs.quota)).slice(0,prefs.quota==='both'?2:1)
      const pickHalo=match(prefs.halo)
      const border=prefs.enabled&&prefs.halo!=='off'&&available.find(w=>w.reset&&pickHalo(w))
      paintHalo(border)
      allowance.hidden=prefs.quota==='off'||!windows.length
      clearTimeout(quotaTimer)
      const reset=Math.min(...windows.filter(w=>w.reset).map(w=>w.reset),border?.reset??Infinity)
      if(prefs.enabled&&Number.isFinite(reset))quotaTimer=setTimeout(display,Math.min(2147483647,Math.max(1,reset-Date.now())))
      allowance.title=windows.map(w=>windowName(w.min)+`${tx('剩余')} `+pct(100-w.used)+(w.reset?' · '+stamp(w.reset)+` ${tx('重置')}`:'')).join('\n')
      allowance.setAttribute('aria-label',allowance.title||tx('剩余额度'))
      allowance.replaceChildren(...windows.map(w=>Ring({percent:100-w.used})))
      context.querySelector('span').textContent=pct(p)
      paintSpeed()
      context.setAttribute('aria-label',`${tx('上下文窗口，已使用')} `+pct(p))
    }
    let lastMarkup
    function render(keep=false){
      if(active<0)return
      const reading=active===0
      const name=reading?tx('上下文窗口'):tx('会话统计')
      panel.setAttribute('aria-label',name)
      panel.toggleAttribute('data-context',reading&&outline.hidden)
      panel.querySelector('.title').textContent=name
      pin.setAttribute('aria-pressed',String(pinned))
      pin.title=pinned?tx('取消固定'):tx('固定面板')
      pin.setAttribute('aria-label',pin.title)
      const frame=reading&&detail.frame
      let markup
      if(!data)markup=`<p class="wait">${tx('暂无用量数据')}</p>`
      else if(reading)markup=contextView(frame?.data||data,frame?.groups||detail.context)+(prefs.dubiasShortcut?detectionLink():'')
      else markup=speedView(data,detail.speed,detail.speed===undefined)
      // An unrelated log write (or the tray polling) must not disturb a
      // focused row, a text selection or the reader's scroll position.
      if(keep&&lastMarkup===markup){place();return}
      const wasOpen=keep?[...body.querySelectorAll('details[open]')].map(x=>x.dataset.group):[]
      const offset=keep?panel.scrollTop:0
      const bodyOffset=keep?body.scrollTop:0
      const listOffset=keep?body.querySelector('.context-list')?.scrollTop:0
      const focused=keep&&root.activeElement?.closest('details')?.dataset.group
      const plotFocused=keep&&root.activeElement?.matches('.plot')
      const onLink=keep&&root.activeElement?.hasAttribute('data-open-detection')
      lastMarkup=markup
      body.innerHTML=markup
      body.querySelectorAll('details').forEach(x=>{
        if(wasOpen.includes(x.dataset.group))x.open=true
        if(x.dataset.group==='more')x.ontoggle=()=>{
          if(x.open&&x.isConnected&&(!report?.version||Date.now()-report.at>10000))queueHistory()
        }
        if(focused===x.dataset.group)x.querySelector('summary')?.focus({preventScroll:true})
      })
      if(onLink)body.querySelector('[data-open-detection]')?.focus({preventScroll:true})
      if(!reading&&data)bindPlot(panel,detail.speed?.body?.series||[])
      if(plotFocused)body.querySelector('.plot')?.focus({preventScroll:true})
      place()
      const list=body.querySelector('.context-list')
      if(list&&listOffset)list.scrollTop=listOffset
      body.scrollTop=bodyOffset
      panel.scrollTop=offset
    }
    function show(n){
      if(host.hidden||!host.isConnected)return
      cancelHover()
      const same=active===n
      active=n
      buttons.forEach((b,i)=>{b.classList.toggle('on',i===n);b.setAttribute('aria-expanded',String(i===n))})
      if(n===0){
        if(!same&&detail.context===undefined)detail.frame=null
        requestBreakdown()
      }
      if(!panel.matches(':popover-open'))panel.showPopover()
      render(same)
    }
    function leave(){
      cancelHover()
      if(!pinned)timer=setTimeout(close,240)
    }
    buttons.forEach((b,n)=>{
      b.onmouseenter=()=>{
        cancelHover()
        if(!pinned&&prefs.hover)showTimer=setTimeout(()=>show(n),115)
      }
      b.onfocus=()=>{if(!pinned&&b.matches(':focus-visible'))show(n)}
      b.onclick=e=>{
        e.preventDefault();e.stopPropagation()
        if(pinned&&active===n)close()
        else {pinned=true;show(n)}
      }
      b.onmouseleave=leave
    })
    panel.onmouseenter=cancelHover
    panel.onmouseleave=leave
    panel.onpointerdown=e=>e.stopPropagation()
    panel.onclick=e=>e.stopPropagation()
    body.addEventListener('toggle',later,true)
    pin.onclick=()=>{pinned=!pinned;render(true)}
    panel.querySelector('.close').onclick=close
    document.addEventListener('pointerdown',e=>{if(active>=0&&!e.composedPath().includes(host))close()},{capture:true,signal})
    document.addEventListener('keydown',e=>{
      if(active>=0&&e.key==='Escape'){e.preventDefault();e.stopPropagation();close()}
    },{capture:true,signal})
    root.addEventListener('focusout',()=>queueMicrotask(()=>{if(!root.activeElement&&!host.matches(':hover')&&!pinned)leave()}))
    window.addEventListener('resize',size,{signal})
    window.addEventListener('scroll',later,{capture:true,passive:true,signal})
    const resizer=new ResizeObserver(changes=>{
      if(!footer||(!changes.some(x=>x.target===model)&&Math.abs(footer.getBoundingClientRect().width-latestWidth)<.5))return
      size()
    })
    if(footer)resizer.observe(footer)
    if(model)resizer.observe(model)
    document.fonts.ready.then(()=>{if(!signal.aborted){measured='';size()}})
    const panelObserver=new ResizeObserver(later)
    panelObserver.observe(body)
    function display(){
      context.hidden=!prefs.context||!data
      speed.hidden=!prefs.speed
      chips()
      panel.querySelector('.chat-tools').hidden=!prefs.popoverTools
      if(!outline.hidden&&(!prefs.popoverTools||!prefs.outline)){
        outline.hidden=true;outline.replaceChildren();body.hidden=false
        if(active===0)requestBreakdown()
      }
      panel.querySelector('[data-outline]').hidden=!prefs.outline
      for(const el of panel.querySelectorAll('[data-id],[data-resume]'))el.hidden=!prefs.session
      host.hidden=!prefs.enabled||(!data&&!num(liveRate))||(context.hidden&&speed.hidden&&allowance.hidden)
      if(host.hidden||buttons[active]?.hidden)close()
      size()
      if(active>=0)render(true)
    }
    const view={close,display,size,refreshSpeed,showingContext:()=>active===0&&outline.hidden,showing:()=>active!==-1}
    views.add(view)
    display()
    return ()=>{
      views.delete(view)
      clearHalo()
      clearTimeout(quotaTimer)
      controller.abort()
      resizer.disconnect();panelObserver.disconnect()
      cancelAnimationFrame(moveFrame);close();host.remove();separate?.remove()
    }
  }
