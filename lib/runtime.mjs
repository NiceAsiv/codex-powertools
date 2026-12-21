import {tester} from './dubias.mjs'
import {createSubagents} from './subagents.mjs'
import {checkUpdates,current} from './updates.mjs'
import {parentPort,workerData} from 'node:worker_threads'
import {createInstaller} from './hot.mjs'
const asset=name=>new URL('../'+name,import.meta.url)
import {Worker} from 'node:worker_threads'
import {stats,locate} from '../stats.mjs'
import fs from 'node:fs'


const widget=fs.readFileSync(asset('widget.js'),'utf8').trim()
const arg=workerData.args[0]
if(arg==='preview'){
 const d=stats(locate(workerData.args[1]))
 if(!d)throw Error('未找到请求数据')
 fs.writeFileSync('preview.html',`<!doctype html><meta charset=utf-8><title>Codex PowerTools</title><style>body{background:#0c0c0e;color:#999;font:13px system-ui;margin:0}main{position:fixed;bottom:5vh;left:50%;transform:translateX(-50%);width:min(680px,94vw)}article{background:#19191c;border:1px solid #343437;border-radius:20px;padding:16px}nav{display:flex;align-items:center;gap:12px;margin-top:32px}span{margin-left:auto}p{text-align:center;font-size:12px}</style><main><article>向 Codex 发送消息…<nav>＋　 Codex ﹀<span></span></nav></article><p>会话快照预览　·　悬停上下文百分比，点击速度查看趋势</p></main><script>${widget}(${JSON.stringify(d).replaceAll('<','\\u003c')},document.querySelector('nav'));document.querySelector('#codex-power-tools').shadowRoot.querySelectorAll('button')[1].click()</script>`)
}else{
 const dubias=tester(workerData.root)
 const children=createSubagents()
 const port=Number(arg||9222)

 const panel=fs.readFileSync(asset('ui/management.js'),'utf8')+';\n'+fs.readFileSync(asset('ui/panel.js'),'utf8').trim()
 const logs=new Worker(new URL('./logs.mjs',import.meta.url),{env:{...process.env,PT_INSTALL_ROOT:workerData.root}})
 logs.unref()
 let pending=false,result=null,stamp='',sent='',at=0
 logs.on('message',d=>{result=d;pending=false})
 logs.on('error',e=>console.error(e.message))
 const probe=()=>{const id=document.querySelector('[data-app-action-sidebar-thread-active=true]')?.dataset.sidebarArchiveThreadId
 const b=[...document.querySelectorAll('button')].find(e=>e.getBoundingClientRect().width&&(e.innerText==='创建聊天分支'||(e.parentElement?.parentElement?.className?.includes?.('composer-control')&&/GPT|模型|model|Astra/i.test(e.innerText+' '+e.ariaLabel))))
 return {hidden:document.hidden,id,ready:!!b,live:document.getElementById('codex-power-tools')?.dataset.thread}}
 let last='',previous=''
 const context=new Worker(new URL('./context-worker.mjs',import.meta.url))
 let snapshot,inFlight=false,requested
 context.on('message',value=>{inFlight=false;snapshot=value})
 context.on('error',e=>{console.error('Context worker:',e.message)})
 const installer=createInstaller(workerData.root,stage=>parentPort.postMessage({stage}),{blocked:workerData.notice?.blocked})
 let mountedVersion=false
 let checked='',news,automatic,nextCheck=0
 async function tick(){
 const targets=await (await fetch('http://127.0.0.1:'+port+'/json/list',{signal:AbortSignal.timeout(3000)})).json()
 const tab=targets.find(t=>t.type==='page'&&t.url.startsWith('app://-/index.html'))
 if(!tab)return
 const ws=new WebSocket('ws://127.0.0.1:'+port+'/devtools/page/'+tab.id)
 const timer=setTimeout(()=>ws.close(),8000)
 try{
 await new Promise((ok,no)=>{ws.onopen=ok;ws.onerror=()=>no(Error('连接失败'))})
 let seq=0
 function run(expression){return new Promise((ok,no)=>{
 ws.onclose=()=>no(Error('已断开'))
 ws.onmessage=e=>{let m=JSON.parse(e.data);if(m.id===seq)m.result?.exceptionDetails?no(Error(m.result.exceptionDetails.exception?.description)):ok(m.result?.result.value)}
 ws.send(JSON.stringify({id:++seq,method:'Runtime.evaluate',params:{expression,returnByValue:true}}))})}
 if(!await run("!!document.getElementById('pt-entry')&&globalThis.__ptVersion==="+JSON.stringify(current))){
 await run(`(()=>{const h=document.getElementById('pt-page')
 if(h){globalThis.__ptRestoring=true;globalThis.__ptResume=h.snapshot?.()||{page:5};h.shadowRoot?.querySelector('button[title=关闭]')?.click()}
 globalThis.__ptReleaseProfile?.();document.getElementById('pt-entry')?.remove()
 document.getElementById('codex-power-tools')?.remove()})()`)
 await run(panel)
 }
 if(!mountedVersion&&await run("!globalThis.__ptRestoring&&!!document.getElementById('pt-entry')&&globalThis.__ptVersion==="+JSON.stringify(current))){
 mountedVersion=true;parentPort.postMessage({ready:true})
 if(workerData.notice)await run("globalThis.__ptProgress?.("+JSON.stringify(workerData.notice)+")")
 }
 if(mountedVersion&&!dubias.busy)await installer.tick(run)
 const query=await run("(()=>{globalThis.__ptAccount?.();const a=document.getElementById('pt-profile'),h=document.getElementById('pt-page');return h?{...h.dataset,request:h.dataset.request+(a?.dataset.request||'')}:a?{days:1,request:'profile'+(a.dataset.request||''),interval:90}:null})()")
 if(Date.now()>nextCheck){
 nextCheck=Date.now()+60000
 const due=await run("globalThis.__ptUpdateDue?.()")
 if(due)checkUpdates(fetch,due).then(info=>{automatic=info})
 }
 if(automatic){
 await run("globalThis.__ptUpdateResult?.("+JSON.stringify(automatic)+")")
 automatic=null
 }
 if(query?.check&&query.check!==checked){
 checked=query.check
 const id=checked
 checkUpdates(fetch,query.channel).then(info=>{if(id===checked)news={id,info}})
 }
 if(news&&news.id===query?.check){
 await run("document.getElementById('pt-page')?.onNews?.("+JSON.stringify(news.info)+")")
 news=null
 }
 if(query&&[1,2,7,30].includes(+query.days)){
 const current=tab.id+query.request
 if(result&&stamp===current&&sent!==at){
 await run("globalThis.__ptAccount?.("+JSON.stringify(result.quota||null)+")")
 if(!query.request.startsWith('profile'))await run("document.getElementById('pt-page')?.receive("+JSON.stringify(result)+")")
 sent=at
 }
 if(!pending&&(stamp!==current||(+query.interval>=15&&Date.now()-at>=query.interval*1000))){
 stamp=current;at=Date.now();pending=true;result=null;logs.postMessage({days:+query.days,refreshPrices:query.pull==='1'})
 }
 }
 const state=await run('('+probe+')()')
 if(state.hidden)return; const file=state.id&&locate(state.id)
 if(query)await dubias.tick(run,state.id,file)
 if(!file||!state.ready){if(state.live)await run("document.getElementById('codex-power-tools')?.remove()");return}
 const agents=await run("globalThis.__ptTrackAgents?.()!==false")?children(state.id):[]
 const revision=file+fs.statSync(file).mtimeMs
 if(!inFlight&&requested!==revision){
 requested=revision;inFlight=true;context.postMessage({file,key:revision})
 }
 const fingerprint=dubias.summary(state.id,file)
 const key=revision+JSON.stringify(fingerprint)+JSON.stringify(agents)+(snapshot?.file===file?snapshot.key:'')
 if(key===last&&state.live===state.id)return
 const data=stats(file)
 if(!data)return
 data.fingerprint=fingerprint
 data.agents=agents
 if(snapshot?.file===file&&snapshot.detail?.total===data.last.total_tokens)data.detail=snapshot.detail
 const mounted=await run(`(()=>{if((${probe})().id!==${JSON.stringify(state.id)})return
 const b=[...document.querySelectorAll('button')].find(e=>e.getBoundingClientRect().width&&(e.innerText==='创建聊天分支'||(e.parentElement?.parentElement?.className?.includes?.('composer-control')&&/GPT|模型|model|Astra/i.test(e.innerText+' '+e.ariaLabel))))
 const a=b.parentElement;
 ${widget}(${JSON.stringify(data)},a)
 const h=document.getElementById('codex-power-tools')
 h.dataset.thread=${JSON.stringify(state.id)}
 h.style.cssText='pointer-events:auto;flex-shrink:0'
 return [h.getBoundingClientRect().toJSON(),b.getBoundingClientRect().toJSON()]})()`)
 if(mounted){last=key;if(previous!==state.id)console.log('Mounted',state.id,mounted);previous=state.id}
 }finally{clearTimeout(timer);ws.close()}
 }
 do{try{await tick()}catch(e){if(e.cause?.code==='ECONNREFUSED')break;console.error(e.message)}
 if(workerData.args.includes('--once'))break
 await new Promise(r=>setTimeout(r,1800))}while(true)
 dubias.stop()
 await context.terminate()
 await logs.terminate()
}




