// Run via test-live.ps1. Return booleans and element counts, never thread IDs,
// chat text, screenshots, model names or the user's current token counts.
import assert from 'node:assert/strict'
import {desktopPages} from './backend/targets.mjs'
const port=Number(process.argv[2]),mode=process.argv[3]
assert(Number.isInteger(port)&&port>0&&port<65536)
assert(['check','panel','probe','history'].includes(mode))
const list=await (await fetch('http://127.0.0.1:'+port+'/json/list',{redirect:'error',signal:AbortSignal.timeout(4000)})).json()
const targets=desktopPages(list)
assert(targets.length,'No Codex desktop page')
async function inspect(panel,layout,history,prices,updates){
  const q=s=>document.querySelector(s)
  const visible=e=>{
    const r=e?.getBoundingClientRect()
    return !!(r&&r.width>0&&r.height>0&&r.right>0&&r.bottom>0&&r.left<innerWidth&&r.top<innerHeight&&getComputedStyle(e).visibility!=='hidden')
  }
  const entry=q('button[data-powertools-entry]'),slot=q('[data-powertools-slot]')
  const bar=q('[data-powertools-inline]')?.shadowRoot
  const btn=bar?.querySelector('.chip.context'),speed=bar?.querySelector('.chip.speed')
  const dashboard=()=>q('[data-powertools-shell]')?.shadowRoot?.querySelector('.workspace')
  const pt=globalThis.__codexPowerTools
  const control=q('[data-composer-navigation-target="reasoning"]')
  const footer=slot?.closest('[data-composer-footer-responsive]')
  const area=q('[data-powertools-inline]')
  const right=[...footer?.querySelectorAll('button,[data-composer-navigation-target="send"]')||[]]
    .filter(el=>el!==control&&visible(el)&&el.getBoundingClientRect().left>=control?.getBoundingClientRect().right-1)
  const separate=!!area?.closest('[data-powertools-line]')
  const beforeActions=!!right.length&&area?.getBoundingClientRect().right<=Math.min(...right.map(el=>el.getBoundingClientRect().left))+1
  const numberShown=button=>visible(button?.querySelector('span'))
  if(layout){
    function rect(el){
      if(!el)return null
      const b=el.getBoundingClientRect()
      return [b.x,b.y,b.width,b.height].map(Math.round)
    }
    return {width:innerWidth,scale:devicePixelRatio,footer:rect(footer),model:rect(control),context:rect(btn),speed:rect(speed),
      actions:right.map(rect),beforeActions,separate,numbers:[numberShown(btn),numberShown(speed)],unit:visible(speed?.querySelector('.unit'))}
  }
  const result={version:pt?.version||null,hidden:document.hidden,
    nextToPlugins:!!entry?.previousElementSibling?.matches('[data-sidebar-destination="builtin:skills"],[data-sidebar-destination="builtin:plugins"]'),
    pluginsVisible:visible(entry?.previousElementSibling),
    turnKeyAvailable:[...document.querySelectorAll('[data-content-search-turn-key]')].some(el=>/[a-f\d]{8}-(?:[a-f\d]{4}-){3}([a-f\d]{12})/i.test(el.dataset.contentSearchTurnKey)),
    available:['[data-thread-user-message-navigation-content]','[data-thread-user-message-navigation-item-id]','[data-thread-user-message-navigation-content] [data-user-message-bubble]','[data-app-action-sidebar-thread-id]','[data-app-shell-titlebar-content],[data-app-shell-main-titlebar]','[data-codex-composer-root] :is([data-composer-surface-variant],[data-composer-surface])','[data-codex-composer-root] :is([data-composer-navigation-target="stop"],button[aria-label^="停止"],button[aria-label^="Stop "])','[data-turn-key]','[data-content-search-turn-key]','[data-content-search-turn-key] [data-user-message-bubble]','[data-content-search-turn-key] [data-content-search-unit-key]'].map(s=>!!q(s)),
    nativeNav:!!q('[data-sidebar-nav-list]'),historyNav:!!q('nav[aria-label="聊天历史记录"],nav[aria-label="Chat history"],aside.app-shell-left-panel nav'),
    model:!!q('[data-composer-navigation-target="reasoning"]'),thread:!!q('[data-app-action-sidebar-thread-active=true],[data-above-composer-conversation-id]'),
    nativeFooter:!!q('[data-composer-footer-responsive]'),composerRoot:!!q('[data-codex-composer-root]'),
    entries:document.querySelectorAll('[data-powertools-entry]').length,entryVisible:visible(entry),
    inNav:!!entry?.closest('[data-sidebar-nav-list],nav,aside'),slots:document.querySelectorAll('[data-powertools-slot]').length,
    slotVisible:visible(area),contextVisible:numberShown(btn),percent:!!btn&&/\d+(\.\d+)?%/.test(btn.textContent),
    speedVisible:numberShown(speed),beforeActions,separate,unit:visible(speed?.querySelector('.unit')),loaded:!!pt?.probe?.().revision,
    revisionTime:Number(pt?.probe?.().revision?.split(':')[0])||0}
  // Only use our own temporary panel. Leave another already-open panel alone.
  if(panel&&!document.hidden&&entry&&pt&&!dashboard()&&!document.querySelector('dialog[open]')){
    let opened
    try{
      const started=performance.now()
      entry.click()
      const page=opened=dashboard()
      result.open=visible(page)
      result.tabs=page?.querySelectorAll('nav [data-tab]').length
      if(history){
        result.immediate=!!page.querySelector('.tiles')
        for(let n=0;n<750&&dashboard()===page&&!page.querySelector('.tiles')&&pt.probe().report;n++)await new Promise(ok=>setTimeout(ok,20))
        if(dashboard()!==page)return result
        result.firstDataMs=page.querySelector('.tiles')?.offsetHeight?Math.round(performance.now()-started):null
        if(result.immediate){
          page.querySelector('[data-picker=range]')?.click()
          result.picker=!!page.querySelector('.pick-menu [aria-selected=true]')
          page.querySelector('[data-picker=range]')?.click()
        }
        for(let n=0;n<75&&dashboard()===page&&pt.probe().report;n++)await new Promise(ok=>setTimeout(ok,200))
        if(dashboard()!==page)return result
        result.history=page.querySelectorAll('.tiles .tile').length===3&&page.querySelectorAll('.heat i').length===336
        result.globalScope=!!page.querySelector('[data-scope]')&&!page.querySelector('[data-detail],[data-filter=range] option[value=current]')
        result.allSources=/^(全部会话|All sessions)/.test(page.querySelector('[data-scope]')?.textContent||'')
        result.breakdown=page.querySelectorAll('.sources [data-source]').length
        result.fits=page.querySelector('article').scrollWidth<=page.querySelector('article').clientWidth+2
        page.querySelector('[data-tab=events]')?.click()
        result.requests=!!page.querySelector('.events tbody td')
        result.sourceFilter=!!page.querySelector('[data-picker=source]')
        result.sessionFilter=!!page.querySelector('[data-filter=session] option[value=current]')
        const filter=page.querySelector('[data-filter=result]')
        result.cacheFilter=!!filter?.querySelector('option[value="cache"]')
        if(filter){
          filter.value='usage'
          filter.dispatchEvent(new Event('change',{bubbles:true}))
          result.filtered=!!page.querySelector('.events tbody td.good')
        }
        page.querySelector('[data-tab=quota]')?.click()
        result.quota=!!page.querySelector('.budget')
        result.pace=!!page.querySelector('.budget .bar span')
        if(prices){
          page.querySelector('[data-tab=prices]')?.click()
          page.querySelector('[data-reprice]')?.click()
          for(let n=0;n<165&&dashboard()===page&&pt.probe().price;n++)await new Promise(ok=>setTimeout(ok,100))
          if(dashboard()!==page)return result
          result.fetched=!pt.probe().price&&!!page.querySelector('.sync-info:not(.bad)')
          result.speedOptions=page.querySelectorAll('[data-tier]').length
          const selected=page.querySelector('[data-tier][aria-pressed=true]')?.dataset.tier
          const mode=page.querySelector('[data-processing][aria-pressed=true]')?.dataset.processing
          result.catalogs=[]
          for(const v of ['standard','fast','ultrafast','batch','flex']){
            const key=v==='flex'?'processing':'tier'
            page.querySelector('[data-'+key+'='+v+']')?.click()
            if(page.querySelector('[data-'+key+'='+v+'][aria-pressed=true]')&&
              page.querySelector('.official a')&&page.querySelector('.official th[colspan="3"]')&&
              page.querySelectorAll('.official tr:has(a) td[data-unit]').length>=5)result.catalogs.push(v)
          }
          if(selected)page.querySelector('[data-tier='+selected+']')?.click()
          if(mode)page.querySelector('[data-processing='+mode+']')?.click()
          result.hasPrices=result.speedOptions===4&&result.catalogs.length===5
        }
      }
      page?.querySelector('[data-tab="settings"]')?.click()
      result.settings=!!page?.querySelector('input[data-pref=enabled]')
      if(updates&&dashboard()===page){
        page.querySelector('[data-group=system]')?.click()
        const check=page.querySelector('[data-update=check]')
        check?.click()
        for(let n=0;n<200&&dashboard()===page&&pt.probe().updates?.action;n++)await new Promise(ok=>setTimeout(ok,100))
        for(let n=0;n<180&&dashboard()===page&&page.querySelector('[data-update=check]:disabled');n++)await new Promise(ok=>setTimeout(ok,100))
        result.checked=!!check&&/暂无更高版本|已是最新版本|发现新版本|Up to date|No newer version|Update available/.test(page.querySelector('[data-release] small')?.textContent||'')
        result.autoCheck=pt.probe().updates?.autoCheck
        result.autoInstall=pt.probe().updates?.autoInstall
      }
      if(history&&dashboard()===page){
        page.querySelector('[data-group=stats]')?.click()
        const start=page.querySelector('[data-detect=start]')
        result.detectionEntry=!!start
        result.hasLocale=['zh','en'].includes(pt.probe().locale)
        if(start){
          for(let n=0;n<75&&dashboard()===page&&!pt.probe().detect?.seen;n++)await new Promise(ok=>setTimeout(ok,100))
          result.detectionReply=!!pt.probe().detect?.seen
          result.targetReady=page.querySelector('[data-detect=start]')?.disabled===false
        }
        result.statsSettings=['review','agent','cli','mask','currency','basis','writeTTL','overviewQuota','iconsOnly'].every(k=>!!page.querySelector('[data-pref='+k+']'))
      }
    }finally{if(opened&&dashboard()===opened)opened.querySelector('[data-close]')?.click();result.closed=!dashboard()}
  }
  return result
}
let passed=false
for(const tab of targets){
  const ws=new WebSocket('ws://127.0.0.1:'+port+'/devtools/page/'+tab.id)
  try{
    const report=await new Promise((ok,fail)=>{
      const timer=setTimeout(()=>fail(Error('No response')),37000);timer.unref()
      ws.onerror=()=>fail(Error('Codex not reachable'))
      ws.onopen=()=>ws.send(JSON.stringify({id:1,method:'Runtime.evaluate',params:{expression:'('+inspect+')('+['panel','history'].includes(mode)+','+(process.argv.includes('--layout'))+','+(mode==='history')+','+process.argv.includes('--refresh-prices')+','+process.argv.includes('--check-updates')+')',returnByValue:true,awaitPromise:true}}))
      ws.onmessage=e=>{
        const msg=JSON.parse(e.data)
        if(msg.id!==1)return
        clearTimeout(timer)
        if(msg.error||msg.result?.exceptionDetails)fail(Error('Check failed in renderer'))
        else ok(msg.result.result.value)
      }
    })
    console.log(JSON.stringify(report))
    if(report.entries===1&&report.inNav&&report.slots===1&&report.slotVisible&&report.contextVisible&&report.percent&&report.loaded&&
      report.speedVisible&&(report.beforeActions||report.separate)
      &&(report.entryVisible||report.nextToPlugins&&!report.pluginsVisible)
      &&(mode!=='history'||report.history&&report.fits&&report.requests&&report.filtered&&report.cacheFilter&&report.globalScope&&report.sourceFilter&&report.sessionFilter&&report.statsSettings&&report.detectionReply)
      &&(!process.argv.includes('--refresh-prices')||report.fetched&&report.hasPrices&&report.picker&&report.immediate)
      &&(!process.argv.includes('--check-updates')||report.checked)
      &&(!['panel','history'].includes(mode)||(report.open&&report.settings&&report.tabs===6&&report.closed)))passed=true
  }finally{ws.close()}
}
if(mode!=='probe'&&!passed)process.exitCode=1
