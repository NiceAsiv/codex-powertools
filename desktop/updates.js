  // Only status and a bounded intent cross the renderer boundary.
  let releaseInfo={state:'idle'},releaseSeen='',updateCommand=null
  const releasesUrl='https://github.com/NiceAsiv/codex-powertools/releases'
  function releaseRow(){
    const {state,latest,checked}=releaseInfo
    const tag=latest?'v'+latest:''
    const link=releasesUrl+(tag?'/tag/'+encodeURIComponent(tag):'')
    const stamp=checked?new Date(checked).toLocaleString(locale==='zh'?'zh-CN':'en-US',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}):''
    const hint={
      idle:tx('从 GitHub 获取 Windows 稳定版。'),checking:tx('正在检查 GitHub Release…'),
      current:tag==='v'+versionLabel?tx('已是最新版本。'):`${tx('暂无更高版本，最新发布为')} `+tag+(locale==='zh'?'。':'.'),
      available:`${tx('发现新版本')} `+tag+(locale==='zh'?'。':'.'),downloading:`${tx('正在下载并校验')} `+tag+'…',
      waiting:tag+` ${tx('已就绪。关闭面板后，所有本机会话空闲 30 秒即可更新。草稿会暂缓更新。')}`,
      cancelled:tx('已取消本次更新。'),manual:tag+` ${tx('需要更新启动组件，请前往 GitHub 下载安装包。')}`,
      offline:tx('暂时无法检查更新，请稍后重试。'),downloadError:tx('下载未完成，仍在使用当前版本。'),
      limited:tx('GitHub 暂时限制了访问，请稍后再试。'),incomplete:tx('发布包或校验信息不完整，已暂停本次更新。'),
      invalid:tx('未能验证或解包更新，已保留当前版本。'),rollback:tag+` ${tx('加载失败，已恢复之前的版本。')}`
    }[state]||''
    const waiting=['downloading','waiting'].includes(state)
    const install=['available','downloadError','invalid','rollback'].includes(state)
    return `<div class="release-name"><b>Codex PowerTools</b><span class="tag">v${versionLabel}</span>
      <a href="${esc(link)}" target="_blank" rel="noopener noreferrer" title="${tx('在 GitHub 查看发布说明')}" aria-label="${tx('查看发布说明')}">${ico('arrow-square-out')}</a>
      <small aria-live="polite">${esc(hint)}${stamp&&!waiting&&['current','available','manual'].includes(state)?' '+esc(stamp)+` ${tx('检查')}`:''}</small></div>
      <div class="actions">
      ${waiting?`<button class="pill" data-update="cancel">${tx('取消更新')}</button>`:
        `<button class="pill" data-update="check" ${state==='checking'?'disabled':''}>${ico('arrow-clockwise')}${state==='checking'?tx('正在检查'):tx('检查更新')}</button>`}
      ${state==='manual'?`<a class="pill" target="_blank" rel="noopener noreferrer" href="${esc(link)}">${tx('前往下载')} ${ico('arrow-square-out')}</a>`:''}
      ${install?`<button class="primary" data-update="install">${state==='available'?tx('下载并热更新'):tx('重试更新')}</button>`:''}</div>`
  }
  function paintRelease(){
    const slot=modal?.querySelector('[data-release]')
    if(!slot)return
    const focus=slot.getRootNode().activeElement?.dataset?.update
    slot.innerHTML=releaseRow()
    if(focus)slot.querySelector('[data-update="'+focus+'"]:enabled')?.focus({preventScroll:true})
  }
  function requestUpdate(action){
    if(!['check','install','cancel'].includes(action))return
    updateCommand={action,seq:Date.now()}
    releaseInfo={...releaseInfo,state:action==='check'?'checking':action==='cancel'?'cancelled':'downloading'}
    paintRelease()
  }
  function receiveUpdate(info){
    if(!info||updateCommand&&info.received!==updateCommand.seq)return
    releaseSeen=JSON.stringify(info)
    releaseInfo=info
    updateCommand=null
    paintRelease()
  }
  function updateProbe(){
    const waiting=releaseInfo.state==='waiting'
    const busy=!waiting||!!modal||!!startupCommand||priceDrafts.size>0||[...views].some(v=>v.showing())||
      !!document.querySelector('[data-composer-navigation-target="stop"],[data-codex-composer-root] button[aria-label^="停止"],[data-codex-composer-root] button[aria-label^="Stop "],[role="alertdialog"],dialog[open]')||
      [...document.querySelectorAll('[data-codex-composer-root] [contenteditable=true],[data-codex-composer-root] textarea')]
        .some(el=>(el.value||el.textContent||'').trim()||el.querySelector('img,[data-mention]'))
    return {...updateCommand,autoCheck:prefs.enabled&&prefs.autoCheck,autoInstall:prefs.enabled&&prefs.autoInstall,busy,seen:releaseSeen}
  }
