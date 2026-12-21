function mount({container}){
    const host=document.createElement('span')
    host.dataset.powertoolsInline='2'
    host.hidden=true
    const root=host.attachShadow({mode:'open'})
    root.innerHTML=`<style>${style}</style>
    <button type="button" class="chip context" aria-label="上下文窗口" aria-expanded="false"><span></span></button>
    <button type="button" class="chip speed" aria-label="会话统计" aria-expanded="false">${ico('gauge')}<span></span></button>
    <section popover="manual" role="dialog" aria-label="用量明细">
      <div class="head"><div class="title"></div><div class="tools">
        <button type="button" class="icon pin" aria-label="固定面板" title="固定面板">${ico('push-pin')}</button>
        <button type="button" class="icon close" aria-label="关闭" title="关闭">${ico('x')}</button>
      </div></div><div class="body"></div>
    </section>`
    container.append(host)
    const [context,speed]=root.querySelectorAll('.chip'), buttons=[context,speed]
    const panel=root.querySelector('section'),body=panel.querySelector('.body'),pin=root.querySelector('.pin')
    const composer=container.closest('[data-codex-composer-root]')||container.parentElement
    const footer=container.closest('[data-composer-footer-responsive]')||composer
    const controller=new AbortController()
    const {signal}=controller
    let active=-1,pinned=false,showTimer,timer,moveFrame
    function cancelHover(){clearTimeout(timer);clearTimeout(showTimer)}
    function close(){
      cancelHover()
      if(panel.matches(':popover-open'))panel.hidePopover()
      active=-1;pinned=false
      for(const b of buttons){b.classList.remove('on');b.setAttribute('aria-expanded','false')}
    }
    function place(){
      if(active<0||!panel.matches(':popover-open'))return
      const b=buttons[active].getBoundingClientRect(),v=window.innerHeight
      const up=b.top-18,down=v-b.bottom-18,above=up>320||up>=down
      panel.style.maxHeight=Math.max(40,above?up:down)+'px'
      const w=panel.offsetWidth,h=panel.offsetHeight
      const left=Math.min(window.innerWidth-w-10,Math.max(10,b.left+b.width/2-w/2))
      panel.style.left=Math.round(left)+'px'
      panel.style.top=Math.round(Math.max(8,above?b.top-h-8:b.bottom+8))+'px'
    }
    function later(){
      if(moveFrame||active<0)return
      moveFrame=requestAnimationFrame(()=>{moveFrame=0;place()})
    }
    function size(){
      if(!footer)return
      const width=footer.getBoundingClientRect().width
      const rgb=getComputedStyle(footer).color.match(/[\d.]+/g)?.slice(0,3).map(Number)
      host.toggleAttribute('dark',!!rgb&&rgb[0]+rgb[1]+rgb[2]>495)
      host.toggleAttribute('compact',width<730)
      host.toggleAttribute('narrow',width<565)
      host.toggleAttribute('tiny',width<420)
      // Preserve room for the right-hand action group in custom densities and zoom levels.
      const right=footer.querySelector('[class*="col-start-3"], [data-composer-navigation-target="send"]')
      if(!host.hidden&&right&&!right.contains(host)){
        const limit=right.getBoundingClientRect().left-5
        for(const mode of ['compact','narrow','tiny']){
          if(host.getBoundingClientRect().right<=limit)break
          host.toggleAttribute(mode,true)
        }
      }
      later()
    }
    function chips(){
      const p=data?.p, s=(detail.speed?.series||data?.series)?.at(-1)?.speed
      const ring=Ring({percent:p})
      ring.style.transform='rotate(-90deg)'
      context.querySelector('svg')?.remove()
      context.prepend(ring)
      context.querySelector('span').textContent=pct(p)
      speed.querySelector('span').innerHTML=dec(s)+'<span class="unit"> tok/s</span>'
      context.setAttribute('aria-label','上下文窗口，已使用 '+pct(p))
      speed.setAttribute('aria-label','会话统计，估算速度 '+dec(s)+' tok/s')
    }
    function render(keep=false){
      if(active<0)return
      const wasOpen=keep?[...body.querySelectorAll('details[open]')].map(x=>x.dataset.group):[]
      const offset=keep?panel.scrollTop:0
      const type=active===0?'context':'speed'
      const name=active===0?'上下文窗口':'会话统计'
      panel.setAttribute('aria-label',name)
      panel.querySelector('.title').innerHTML=ico(active===0?'stack':'chart-line')+name
      pin.setAttribute('aria-pressed',String(pinned))
      pin.title=pinned?'取消固定':'固定面板'
      pin.setAttribute('aria-label',pin.title)
      if(!data)body.innerHTML='<p class="wait">等待本地会话写入用量记录</p>'
      else {
        body.innerHTML=(active===0?contextView:speedView)(data,detail[type],detail[type]===undefined)
        body.querySelectorAll('details').forEach(x=>{if(wasOpen.includes(x.dataset.group))x.open=true})
        if(active===1)bindPlot(panel,detail.speed?.series||data.series)
      }
      panel.scrollTop=offset
      place()
    }
    function show(n){
      if(host.hidden||!host.isConnected)return
      cancelHover()
      const same=active===n
      active=n
      buttons.forEach((b,i)=>{b.classList.toggle('on',i===n);b.setAttribute('aria-expanded',String(i===n))})
      if(n===0)requestBreakdown()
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
        if(!pinned)showTimer=setTimeout(()=>show(n),115)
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
    const resizer=new ResizeObserver(size)
    if(footer)resizer.observe(footer)
    const panelObserver=new ResizeObserver(later)
    panelObserver.observe(body)
    const theme=new MutationObserver(size)
    theme.observe(document.documentElement,{attributes:true,attributeFilter:['class','data-theme','style']})
    function display(){
      context.hidden=!prefs.context
      speed.hidden=!prefs.speed
      host.hidden=!data || (!prefs.context&&!prefs.speed)
      if(host.hidden)close()
      chips();size()
      if(active>=0)render(true)
    }
    const view={close,display,showingContext:()=>active===0}
    views.add(view)
    display()
    return ()=>{
      views.delete(view)
      controller.abort()
      resizer.disconnect();panelObserver.disconnect();theme.disconnect()
      cancelAnimationFrame(moveFrame);close();host.remove()
    }
  }
