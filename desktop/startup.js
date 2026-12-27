  // The tray owns these settings. Show only its confirmed state.
  // Fields: sign-in (0/1/2), watch new launches, force at sign-in, force on reconnect, auto.
  let startupExpanded=false
  function startupPanel(){
    if(!startupState)return `<div class="option"><small>${tx('连接 Windows 托盘助手后可调整启动方式。')}</small></div>`
    const [login,watch,loginForce,coldForce,auto]=startupState
    const busy=startupCommand?'disabled':''
    const expanded=startupExpanded
    const row=(key,label,hint,choices,value)=>`<div class="option" data-option="${key}">
      <div><b>${label}</b><small id="pt-${key}-hint">${hint}</small></div>
      <div class="actions"><select aria-label="${label}" aria-describedby="pt-${key}-hint" data-startup="${key}" ${busy}>${choice(choices,value)}</select></div></div>`
    const toggle=(key,label,hint,on,ready)=>`<div class="option" data-option="${key}">
      <div><label for="pt-${key}">${label}</label><small id="pt-${key}-hint">${hint}</small></div>
      <input type="checkbox" role="switch" id="pt-${key}" data-startup="${key}" aria-describedby="pt-${key}-hint pt-force-risk"
        ${on==='1'&&ready?'checked':''} ${ready?busy:'disabled'}></div>`
    return `${auto==='0'?`<div class="option"><small>${tx('托盘已暂停自动连接。恢复后，助手才会打开或重连 Codex。')}</small></div>`:''}
      ${row('login',tx('登录 Windows 时'),login==='2'?tx('登录时只打开一次。Codex 已运行时优先连接，保留普通窗口。'):tx('只控制 PowerTools 的登录启动项。'),
        [tx('不启动'),tx('仅启动助手'),tx('同时打开 Codex')],login)}
      ${row('watch',tx('Codex 启动时'),watch==='1'?tx('普通窗口会关闭并重新打开，期间可能闪屏。'):tx('关窗后若 Codex 仍在后台，可从任务栏返回。完全退出后，双击助手托盘图标可直接加载。'),
        [tx('保留普通窗口'),tx('自动重开并连接')],watch)}
      <div class="option"><button class="text-btn" data-advanced-startup aria-expanded="${expanded}" aria-controls="pt-force">
        ${tx('高级选项')}${ico('caret-right')}</button>
        <small aria-live="polite">${busy?tx('正在应用…'):''}</small></div>
      <div id="pt-force" ${expanded?'':'hidden'}>
        <small id="pt-force-risk">${tx('仅限会话空闲且窗口已隐藏的 Codex 进程。强制退出可能导致未保存的内容丢失。')}</small>
        ${toggle('loginForce',tx('登录冲突时允许强制退出'),login==='2'?tx('仅在其他启动项抢先打开 Codex 时尝试。'):tx('需先选择「同时打开 Codex」。'),loginForce,login==='2')}
        ${toggle('coldForce',tx('自动重连时允许强制退出'),watch==='1'?tx('仅在请求正常关闭后进程仍驻留时尝试。'):tx('需先选择「自动重开并连接」。'),coldForce,watch==='1')}
      </div>`
  }
  function paintStartup(restore){
    const slot=modal?.querySelector('[data-startup-panel]')
    if(!slot)return
    const active=slot.getRootNode().activeElement
    const key=restore||active?.dataset?.startup||active?.dataset?.picker||startupCommand?.key
    const focus=slot.contains(active)||!!startupCommand
    if(picker&&slot.contains(picker.trigger))closePicker()
    slot.innerHTML=startupPanel()
    enhanceMenus(slot)
    if(focus){
      const control=key&&slot.querySelector(`[data-picker="${key}"],input[data-startup="${key}"]`)
      const target=control&&!control.disabled?control:slot.querySelector('[data-advanced-startup]')
      target?.focus({preventScroll:true})
    }
  }
  function startupProbe(){
    const visible=tab==='settings'&&!!modal?.querySelector('[data-startup-panel]')
    if(startupState&&!startupCommand&&!visible)return null
    return {seen:startupState,command:startupCommand,visible}
  }
  function requestStartup(key,value){
    if(!startupState||startupCommand||!modal?.querySelector('[data-startup-panel]'))return
    const action=key+value
    if(!/^(login[012]|watch[01]|loginForce[01]|coldForce[01])$/.test(action))return
    const id=Array.from(crypto.getRandomValues(new Uint8Array(6)),x=>x.toString(16).padStart(2,'0')).join('')
    startupCommand={id,action,key}
    startupTimer=setTimeout(()=>{
      startupCommand=null;startupState=''
      current.paintStartup()
    },60000)
    paintStartup()
  }
  function receiveStartup({state,open,ack,result}){
    if(!/^[012][01]{4}$/.test(state))return false
    const changed=state!==startupState
    startupState=state
    const done=startupCommand&&ack===startupCommand.id
    const restore=done&&startupCommand.key
    if(done){
      clearTimeout(startupTimer);startupCommand=null
    }
    if(open){
      if(document.hidden)return false
      if(modal?.open){
        closePicker();group='system';navigate('settings')
      }else openDashboard('settings','system')
      modal?.querySelector('[data-group=system]')?.focus({preventScroll:true})
    }else if(changed||done)paintStartup(restore)
    if(done&&modal?.querySelector('[data-startup-panel]')){
      notice(result==='ok'?tx('已保存'):result==='cancel'?tx('已取消更改'):tx('未能更改启动设置，请检查托盘助手。'))
    }
    return true
  }
