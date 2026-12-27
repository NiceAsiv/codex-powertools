// The original select owns the value and change event. The visible listbox lives
  // in the top layer, so a narrow scrolling pane cannot clip the list.
  let picker=null,pickerCount=0
  function closePicker(restore=false){
    if(!picker)return
    const {trigger,list,controller}=picker
    picker=null
    controller.abort()
    list.remove()
    trigger.setAttribute('aria-expanded','false')
    trigger.removeAttribute('aria-controls')
    if(restore&&trigger.isConnected)trigger.focus({preventScroll:true})
    if(queuedPaint)queueMicrotask(()=>{if(queuedPaint&&!picker)repaintWhenIdle()})
  }
  function enhanceMenus(container){
    for(const select of container.querySelectorAll('select:not([hidden])')){
      const trigger=document.createElement('button')
      const name=select.getAttribute('aria-label')
      trigger.type='button'
      trigger.className='pick-btn'
      trigger.dataset.picker=select.dataset.filter||select.dataset.pref||select.dataset.startup
      trigger.disabled=select.disabled
      trigger.setAttribute('aria-haspopup','listbox')
      if(select.hasAttribute('aria-describedby'))trigger.setAttribute('aria-describedby',select.getAttribute('aria-describedby'))
      trigger.setAttribute('aria-expanded','false')
      const showValue=()=>{
        const label=select.selectedOptions[0]?.textContent||name
        trigger.innerHTML=`<span>${esc(label)}</span>${ico('caret-down')}`
        trigger.setAttribute('aria-label',name+(locale==='zh'?'，':', ')+label)
        trigger.title=label
      }
      showValue()
      select.hidden=true
      select.after(trigger)
      select.onchange=showValue
      trigger.onclick=e=>{
        e.stopPropagation()
        if(picker?.trigger===trigger){closePicker(true);return}
        openPicker(trigger,select)
      }
      trigger.onkeydown=e=>{
        if(!['ArrowUp','ArrowDown'].includes(e.key))return
        e.preventDefault();e.stopPropagation()
        openPicker(trigger,select)
      }
    }
  }
  function openPicker(trigger,select){
    closePicker()
    const list=document.createElement('div'),controller=new AbortController()
    const {signal}=controller
    picker={trigger,list,controller}
    list.id='pt-choices-'+(++pickerCount)
    list.className='pick-menu'
    list.popover='manual';list.tabIndex=-1
    list.setAttribute('role','listbox')
    list.setAttribute('aria-label',select.getAttribute('aria-label'))
    trigger.setAttribute('aria-controls',list.id)
    trigger.setAttribute('aria-expanded','true')
    const items=Array.from(select.options,(option,i)=>{
      const li=document.createElement('div')
      li.id=list.id+'-'+i
      li.setAttribute('role','option')
      li.setAttribute('aria-selected',String(option.selected))
      li.title=option.textContent
      li.innerHTML=`<span>${esc(option.textContent)}</span>${ico('check')}`
      li.onpointermove=()=>highlight(i,false)
      li.onclick=e=>{e.stopPropagation();choose(i,e.isTrusted)}
      list.append(li)
      return li
    })
    let active=-1,buffer='',lastType=0
    function highlight(i,scroll=true){
      if(active===i)return
      items[active]?.classList.remove('active')
      active=i
      const option=items[i]
      option.classList.add('active')
      list.setAttribute('aria-activedescendant',option.id)
      if(scroll)option.scrollIntoView({block:'nearest'})
    }
    function choose(index,trusted){
      const changed=select.selectedIndex!==index
      closePicker()
      if(changed){
        if(select.dataset.startup){
          if(trusted)requestStartup(select.dataset.startup,select.options[index].value)
          return
        }
        select.selectedIndex=index
        select.dispatchEvent(new Event('change',{bubbles:true}))
      }
      modal?.querySelector(`[data-picker="${trigger.dataset.picker}"]`)?.focus({preventScroll:true})
    }
    function position(){
      const b=trigger.getBoundingClientRect()
      const width=Math.min(innerWidth-20,Math.max(176,b.width,list.scrollWidth+4))
      const below=innerHeight-b.bottom-14,above=b.top-14
      const up=below<Math.min(330,items.length*34+12)&&above>below
      const left=b.left+width>innerWidth-12?b.right-width:b.left
      list.style.width=width+'px'
      list.style.maxHeight=Math.max(64,Math.min(362,up?above:below))+'px'
      list.style.left=Math.max(10,Math.min(left,innerWidth-10-width))+'px'
      list.style.top=(up?Math.max(8,b.top-list.offsetHeight-6):b.bottom+6)+'px'
    }
    modal.append(list)
    list.showPopover()
    position()
    list.focus({preventScroll:true});highlight(Math.max(0,select.selectedIndex))
    list.onkeydown=e=>{
      e.stopPropagation()
      if(e.key==='Tab'){closePicker(true);return}
      e.preventDefault()
      if(e.key==='Enter'||e.key===' ')return choose(active,e.isTrusted)
      if(e.key==='Home')return highlight(0)
      if(e.key==='End')return highlight(items.length-1)
      if(['ArrowDown','ArrowUp'].includes(e.key))return highlight((active+(e.key==='ArrowDown'?1:-1)+items.length)%items.length)
      if(e.key.length===1&&!e.ctrlKey&&!e.metaKey){
        buffer=(Date.now()-lastType<700?buffer:'')+e.key.toLowerCase()
        lastType=Date.now()
        const i=items.findIndex(el=>el.title.toLowerCase().startsWith(buffer))
        if(i>=0)highlight(i)
      }
    }
    document.addEventListener('pointerdown',e=>{
      const path=e.composedPath()
      if(!path.includes(list)&&!path.includes(trigger))closePicker()
    },{signal,capture:true})
    // A pending scroll event from bringing the trigger into view may arrive
    // after the menu opens. Dismiss only if its anchor actually moved.
    const article=modal.querySelector('article'),top=article.scrollTop
    article.addEventListener('scroll',()=>{if(article.scrollTop!==top)closePicker()},{signal,passive:true})
    window.addEventListener('resize',position,{signal})
  }
