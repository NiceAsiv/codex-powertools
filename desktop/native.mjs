// Standalone variant of lib/runtime.mjs. Use the upstream launcher-verified
// loopback port, and only the Codex desktop renderer. No HTTP listener here.
import fs from 'node:fs'
import {createInterface} from 'node:readline'
import path from 'node:path'
import {fetchRates} from './backend/pricing.mjs'
import {setTimeout as delay} from 'node:timers/promises'
import createBackend,{locate,stats} from './backend/main.mjs'
import {verifiedPages,guardedExpression} from './backend/targets.mjs'
import {createHistory} from './backend/analytics.mjs'
import {createDetection} from './backend/detection.mjs'
// Duplex stdio is inherited from this renderer's tray parent. No extra
// listener, files to poll, or generic command channel. Only the native tray
// may approve changes and report the effective settings.
export function connectStartup(input,output,onWake){
  const lines=createInterface({input,crlfDelay:Infinity})
  let background=false
  let state='',pending='',ack='',result='',openUntil=0,viewing=false
  lines.on('line',line=>{
    if(line==='PT1 background'||line==='PT1 foreground'){
      const was=background
      background=line==='PT1 background'
      if(was&&!background)onWake()
      return
    }
    const row=/^PT1 (0|[0-9a-f]{12}) (ok|error|cancel|open) ([012][01]{4})$/.exec(line.trim())
    if(!row)return
    const [,id,status,flags]=row
    if(id!=='0'){
      if(id!==pending||status==='open')return
      pending='';ack=id;result=status
    }else if(status==='open')openUntil=Date.now()+8000
    state=flags
    onWake()
  })
  // Warm the first settings view while the renderer mounts. Refresh the
  // Windows shortcut on entry only, never on the recurring idle probe.
  output.write('PT1 0 read\n')
  return {
    close:()=>lines.close(),
    // Only slow down after both Windows and the page confirm the app is hidden.
    pollMs:hidden=>background&&hidden&&!pending&&openUntil<=Date.now()?6000:1400,
    async sync(run,page){
      const active=page.startup
      const open=openUntil>Date.now()&&!page.hidden
      if(!viewing&&active?.visible&&state&&!pending)output.write('PT1 0 read\n')
      viewing=!!(active?.visible||open)
      if(!active&&!open)return
      const cmd=active?.command
      if(!page.hidden&&state&&!pending&&cmd&&cmd.id!==ack&&
          typeof cmd.id==='string'&&/^[0-9a-f]{12}$/.test(cmd.id)&&
          typeof cmd.action==='string'&&/^(login[012]|watch[01]|loginForce[01]|coldForce[01])$/.test(cmd.action)){
        pending=cmd.id
        output.write('PT1 '+cmd.id+' '+cmd.action+'\n')
      }
      if(open||state&&(active.seen!==state||ack&&cmd?.id===ack)){
        const info={state,open,ack,result}
        if(await run(`globalThis.__codexPowerTools.startup(${JSON.stringify(info)})`)&&open)openUntil=0
      }
    }
  }
}
// The endpoint often comes up several seconds before the actual desktop page.
// A short burst only during startup keeps the normal and hidden cadences intact.
export function startupPollMs(elapsed,hasPage,steadyMs){
  if(elapsed<0||elapsed>=12000||steadyMs>1400)return steadyMs
  return Math.min(steadyMs,!hasPage&&elapsed<5000?180:400)
}
export async function runDesktop(host,browserPath,lifetime){
const read=name=>fs.readFileSync(new URL(name,import.meta.url),'utf8')
const source=read('./renderer.js'),fonts=read('./fonts.json')
const port=Number(process.argv[2])
if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid local Codex port')
const smoke=process.argv.includes('--check-renderer')
if(smoke && (!process.argv.includes('--once') ||
    !/[\\/]codex-powertools-test-[a-f0-9]{32}[\\/]codex-home$/i.test(process.env.CODEX_HOME||''))){
  throw Error('Run the UI smoke test with a disposable profile only')
}
const backend=createBackend()
const detection=createDetection()
let trayLocale=''
const managed=process.argv.includes('--managed')
const runId=managed && /^[0-9a-f]{12}$/.test(process.argv[4]||'')?process.argv[4]:null
const started=Date.now()
const traceFile=path.join(host.root,'launch.log')
let phase='init',lastMount='',lastTargets=-1,stop='completed'
function trace(message){
  if(!runId)return
  try{
    if(fs.existsSync(traceFile)&&fs.statSync(traceFile).size>=524288){
      fs.copyFileSync(traceFile,path.join(host.root,'launch.previous.log'))
      fs.truncateSync(traceFile)
    }
    fs.appendFileSync(traceFile,`${new Date().toISOString()} run=${runId} src=renderer ms=${Date.now()-started} ${message}\r\n`)
  }catch{}
}
host.log(trace)
trace('event=start version=__PT_VERSION__')
const history=createHistory(managed?path.join(host.root,'cache'):null,true)
const jobs=new Map()
let wake=false,interrupt
const tray=managed&&process.argv.includes('--tray')&&process.env.PT_TRAY_PREFS==='1'
  ?connectStartup(process.stdin,process.stdout,()=>{wake=true;interrupt?.()}):null
async function deliver(run,name,id,load){
  const job=jobs.get(name)
  if(job&&!job.done)return
  if(!Number.isSafeInteger(id)||id<1){jobs.delete(name);return}
  if(job?.id!==id){
    const next={id}
    jobs.set(name,next)
    next.ready=load().catch(()=>null).then(result=>{next.result=result;next.done=true;wake=true})
    return
  }
  await run(`globalThis.__codexPowerTools.${name}(${id},${JSON.stringify(job.result)})`)
  jobs.delete(name)
}
let lastId,lastRevision,lastStats,confirmed=false
let prevStatus='',pageHidden=false,readyOnce=false
function reportMount(page){
  pageHidden=!!page?.hidden
  if(page?.sidebar&&page.composer)readyOnce=true
  if(smoke||process.argv.includes('--once'))return
  const state=page?.sidebar?'sidebar-ready':page?.composer?'composer-ready':'waiting-for-sidebar'
  const detail=`state=${state} sidebar=${!!page?.sidebar} composer=${!!page?.composer} hidden=${!!page?.hidden} paused=${!!page?.paused}`
  if(detail!==lastMount){trace('event=mount '+detail);lastMount=detail}
  if(state===prevStatus)return
  try{fs.writeFileSync(path.join(host.root,'launcher.status'),state);prevStatus=state}catch{}
}
async function refresh(run){
  phase='probe'
  let page=await run('globalThis.__codexPowerTools?.version==="__PT_VERSION__" && globalThis.__codexPowerTools.uiRevision===29 ? globalThis.__codexPowerTools.probe() : null')
  if(!page){
    phase='mount'
    if(!failures)trace('event=install-ui')
    page=await run(`(()=>{globalThis.__codexPowerTools?.dispose?.();globalThis.__codexPowerTools=${source}(${fonts});return globalThis.__codexPowerTools.probe()})()`)
  }
  if(smoke){
    const report=await run(`(()=>{
      const button=document.querySelector('[data-powertools-entry]')
      const dashboard=()=>document.querySelector('[data-powertools-shell]')?.shadowRoot?.querySelector('.workspace')
      const result={version:globalThis.__codexPowerTools.version,sidebar:!!button?.getClientRects().length,
        composer:!!document.querySelector('[data-powertools-slot]'),nativeNav:!!document.querySelector('[data-sidebar-nav-list]'),
        loaded:document.readyState==='complete',hidden:document.hidden,buttons:document.querySelectorAll('button').length,
        signIn:!button&&/登录|登入|sign in|log in/i.test(document.body.innerText),
        opened:false,settings:false,closed:false}
      if(!button||dashboard())return result
      button.click()
      const page=dashboard()
      result.opened=!!page?.getClientRects().length
      page?.querySelector('[data-tab=settings]')?.click()
      result.settings=!!page?.querySelector('input[data-pref=enabled]')
      page?.querySelector('[data-close]')?.click()
      result.closed=!dashboard()
      return result
    })()`)
    confirmed=report?.version==='__PT_VERSION__' && report.loaded && report.sidebar && report.composer && report.opened && report.settings && report.closed
    console.log(JSON.stringify(report))
    return
  }
  reportMount(page)
  history.setActive(!page.hidden&&!page.paused&&!!page.historyOpen)
  backend.setActive(!page.hidden&&!page.paused&&!!page.contextOpen)
  phase='sync'
  if(managed&&['zh','en'].includes(page.locale)&&page.locale!==trayLocale){
    try{
      fs.writeFileSync(path.join(host.root,'ui-language.txt'),page.locale)
      trayLocale=page.locale
    }catch{}
  }
  if(detection.busy||page.detect){
    const file=page.id?locate(page.id):null
    const query=page.detect
    const info=detection.read(page.id,file,query?.command,!page.paused&&(!page.hidden||detection.busy))
    const json=JSON.stringify(info)
    if(query&&query.seen!==json)await run(`globalThis.__codexPowerTools.detection(${json})`)
    if(detection.busy&&page.updates)page.updates.busy=true
  }
  if(tray)await tray.sync(run,page)
  const swap=await host.sync(page,run,lastTargets===1)
  if(swap)return swap
  if(page.hidden)return
  // Leave disk scans and pricing off the first paint of an empty app shell.
  if(managed&&!readyOnce&&!page.sidebar&&!page.composer&&Date.now()-started<10000)return
  await deliver(run,'history',page.report,()=>history(page.id,page.known))
  await deliver(run,'pricing',page.price,()=>fetchRates())
  if(!page?.id||page.paused)return
  const id=page.id,file=locate(id)
  if(!file){
    if(page.revision)await run(`globalThis.__codexPowerTools.receive(${JSON.stringify(id)},null,null)`)
    return
  }
  const footerLimit=Number.isSafeInteger(page.footerLimit)&&page.footerLimit>0?page.footerLimit:0
  const st=fs.statSync(file),revision=st.mtimeMs+':'+st.size+':'+footerLimit
  if(page.revision===revision&&!page.need)return
  const previous=lastId===id?lastStats:null
  if(lastId!==id||lastRevision!==revision){
    lastStats=stats(file,footerLimit);lastId=id;lastRevision=revision
  }
  if(!lastStats)return
  const args=[id,revision,lastStats]
  // When the user is reading the panel, deliver the usage record and its
  // breakdown together. Non-usage log writes need no tokenizer work.
  const changed=!previous||previous.usage.total_tokens!==lastStats.usage.total_tokens||
    previous.steps!==lastStats.steps||previous.compact!==lastStats.compact||
    previous.window!==lastStats.window||previous.model!==lastStats.model
  if(page.need||page.contextOpen&&changed){
    const result=(await backend.inspect({kind:'context',id}))?.result
    args.push(result?.total===lastStats.usage.total_tokens?result:null)
  }
  await run(`globalThis.__codexPowerTools.receive(...${JSON.stringify(args)})`)
}
async function tick(){
  phase='list'
  const tabs=await verifiedPages(port,browserPath),tab=tabs[0]
  if(lifetime.aborted)return
  if(tabs.length!==lastTargets){trace('event=targets eligible='+tabs.length);lastTargets=tabs.length}
  if(!tab){
    if(prevStatus && prevStatus!=='waiting-for-sidebar')reportMount(null)
    return
  }
  phase='connect'
  const ws=new WebSocket('ws://127.0.0.1:'+port+'/devtools/page/'+tab.id)
  const timer=setTimeout(()=>ws.close(),15000)
  const disconnect=()=>ws.close()
  lifetime.addEventListener('abort',disconnect,{once:true})
  try{
    await new Promise((ok,no)=>{ws.onopen=ok;ws.onerror=()=>no(Error('连接失败'));ws.onclose=()=>no(Error('已断开'))})
    let seq=0
    function run(expression){return new Promise((ok,no)=>{
      if(lifetime.aborted||ws.readyState!==WebSocket.OPEN)return no(Error('已断开'))
      ws.onclose=()=>no(Error('已断开'))
      ws.onmessage=e=>{
        let m
        try{m=JSON.parse(e.data)}catch{return no(Error('Invalid local response'))}
        if(m?.id!==seq)return
        if(m.error||m.result?.exceptionDetails)no(Error('页面尚未就绪'))
        else ok(m.result?.result?.value)
      }
      ws.send(JSON.stringify({id:++seq,method:'Runtime.evaluate',params:{expression:guardedExpression(expression),returnByValue:true}}))
    })}
    return await refresh(run)
  }finally{lifetime.removeEventListener('abort',disconnect);clearTimeout(timer);ws.close()}
}
let failures=0
let swap
do {
  if(lifetime.aborted){stop='tray-exit';break}
  if(managed){
    try{if(fs.readFileSync(path.join(host.root,'launcher.enabled'),'utf8')!==host.generation){stop='upgraded';break}}catch{stop='disabled';break}
  }
  if(host.expired()){stop='mount-timeout';break}
  try{swap=await tick();if(swap){stop='swap';break}if(failures)trace('event=recovered');failures=0}
  catch(e){
    if(lifetime.aborted){stop='tray-exit';break}
    if(e.message==='Local endpoint changed'){stop='endpoint-changed';break}
    failures++
    const refused=e.cause?.code==='ECONNREFUSED'
    if(failures===1||failures%4===0||refused)trace(`event=retry phase=${phase} count=${failures} refused=${refused}`)
    if(refused || failures>15){stop=refused?'client-offline':'retry-limit';break}
    console.error('PowerTools: retrying local desktop connection.')
  }
  if(process.argv.includes('--once')||confirmed)break
  // An explicit restore or a completed job interrupts the hidden-window delay.
  if(wake&&!failures){wake=false;continue}
  const pending=Array.from(jobs.values()).filter(job=>!job.done).map(job=>job.ready)
  if(tray&&!failures)pending.push(new Promise(resolve=>{interrupt=resolve}))
  const steady=tray&&!failures&&!detection.busy?tray.pollMs(pageHidden):1400
  const interval=managed&&!pageHidden&&!readyOnce&&!failures&&!detection.busy
    ?startupPollMs(Date.now()-started,lastTargets>0,steady):steady
  const timeout=delay(interval,undefined,{signal:lifetime}).catch(e=>{if(e.name!=='AbortError')throw e})
  if(failures||!pending.length)await timeout
  else await Promise.race([timeout,...pending])
  interrupt=null;wake=false
}while(true)
tray?.close()
history.close()
backend.close()
trace('event=stop reason='+stop)
await detection.close()
if(smoke&&!confirmed)process.exitCode=1
return swap
}
