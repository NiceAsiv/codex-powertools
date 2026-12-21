// Standalone variant of lib/runtime.mjs. Use the upstream launcher-verified
// loopback port, and only the Codex desktop renderer. No HTTP listener here.
import fs from 'node:fs'
import {setTimeout as delay} from 'node:timers/promises'
import createBackend,{locate,stats} from './backend/main.mjs'
const read=name=>fs.readFileSync(new URL(name,import.meta.url),'utf8')
const source=read('./renderer.js'),fonts=read('./fonts.json')
const port=Number(process.argv[2])
if(!Number.isInteger(port)||port<1||port>65535)throw Error('Use the Codex PowerTools shortcut')
const backend=createBackend()
let lastId,lastRevision,lastStats
async function refresh(run){
  let page=await run('globalThis.__codexPowerTools?.probe()')
  if(!page){
    await run(`globalThis.__codexPowerTools=${source}(${fonts});void 0`)
    page=await run('globalThis.__codexPowerTools.probe()')
  }
  if(!page?.id||page.hidden)return
  const id=page.id,file=locate(id)
  if(!file){
    if(page.revision)await run(`globalThis.__codexPowerTools.receive(${JSON.stringify(id)},null,null)`)
    return
  }
  const st=fs.statSync(file),revision=st.mtimeMs+':'+st.size
  if(page.revision===revision&&!page.need)return
  if(lastId!==id||lastRevision!==revision){
    lastStats=stats(file);lastId=id;lastRevision=revision
  }
  if(!lastStats)return
  const args=[id,revision,lastStats]
  if(page.need)args.push((await backend.inspect({kind:'context',id}))?.result??null)
  await run(`globalThis.__codexPowerTools.receive(...${JSON.stringify(args)})`)
}
async function tick(){
  const targets=await (await fetch('http://127.0.0.1:'+port+'/json/list',{redirect:'error',signal:AbortSignal.timeout(3000)})).json()
  const tab=targets.find(t=>t.type==='page'&&/^app:\/\/-\/index\.html(?:[?#]|$)/.test(t.url))
  if(!tab)return
  const ws=new WebSocket('ws://127.0.0.1:'+port+'/devtools/page/'+tab.id)
  const timer=setTimeout(()=>ws.close(),15000)
  try{
    await new Promise((ok,no)=>{ws.onopen=ok;ws.onerror=()=>no(Error('连接失败'));ws.onclose=()=>no(Error('已断开'))})
    let seq=0
    function run(expression){return new Promise((ok,no)=>{
      if(ws.readyState!==WebSocket.OPEN)return no(Error('已断开'))
      ws.onclose=()=>no(Error('已断开'))
      ws.onmessage=e=>{
        const m=JSON.parse(e.data)
        if(m.id!==seq)return
        if(m.error||m.result?.exceptionDetails)no(Error('页面尚未就绪'))
        else ok(m.result?.result?.value)
      }
      ws.send(JSON.stringify({id:++seq,method:'Runtime.evaluate',params:{expression,returnByValue:true}}))
    })}
    await refresh(run)
  }finally{clearTimeout(timer);ws.close()}
}
let failures=0
do {
  try{await tick();failures=0}
  catch(e){
    if(e.cause?.code==='ECONNREFUSED' || ++failures>15)break
    console.error('PowerTools: retrying local desktop connection.')
  }
  if(process.argv.includes('--once'))break
  await delay(1400)
}while(true)
process.exit(0)
