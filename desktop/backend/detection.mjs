// Only explicitly requested probes load the SDK and its reference bank.
// Outputs stay in a short-lived worker. The renderer gets a bounded summary.
import {Worker,workerData,parentPort} from 'node:worker_threads'
import {detect,target} from './dubias.mjs'

function classifyError(error){
  if(error?.name==='AbortError')return 'cancelled'
  if(/登录/.test(error?.message))return 'login'
  if(/未找到商店版/.test(error?.message))return 'missing'
  if(/工具调用/.test(error?.message))return 'tools'
  if(/参考库/.test(error?.message))return 'bank'
  return 'error'
}
export function project(result){
  const decisions=['partial','scored','unscorable','not_model']
  if(!decisions.includes(result.decision)||!Number.isInteger(result.used)||result.used<0||result.used>3)throw Error('invalid')
  const rows=result.results.slice(0,5).filter(x=>Number.isFinite(x.score)).map(x=>({
    name:String(x.display_name||x.model||'—').slice(0,90),
    score:x.score,probability:Number.isFinite(x.probability)&&x.probability>=0&&x.probability<=1?x.probability:null
  }))
  if(result.decision==='scored'&&!rows.length)throw Error('invalid')
  return {decision:result.decision,used:result.used,date:String(result.date||'').slice(0,10),rows}
}
if(parentPort&&workerData?.dubias){
  const control=new AbortController()
  parentPort.once('message',()=>control.abort())
  let step=0
  detect(workerData.settings,control.signal,()=>parentPort.postMessage({step:++step}))
    .then(raw=>parentPort.postMessage({result:project(raw)}))
    .catch(e=>parentPort.postMessage({error:classifyError(e)}))
}
function execute(settings,signal,onStep){
  return new Promise(resolve=>{
    const w=new Worker(new URL(import.meta.url),{execArgv:[],workerData:{dubias:true,settings}})
    let done=false,timer
    function finish(value){
      if(done)return
      done=true;clearTimeout(timer)
      signal.removeEventListener('abort',stop)
      void w.terminate()
      resolve(signal.aborted?{error:'cancelled'}:value)
    }
    function stop(){
      // Abort the worker's ephemeral CLI child before releasing the worker.
      w.postMessage('stop')
      timer=setTimeout(()=>finish({error:'cancelled'}),4000)
    }
    w.on('message',message=>{
      if(message.step)onStep(message.step)
      else finish(message)
    })
    w.once('error',()=>finish({error:'error'}))
    w.once('exit',()=>finish({error:'error'}))
    signal.addEventListener('abort',stop,{once:true})
    if(signal.aborted)stop()
  })
}
const signature=(id,t)=>JSON.stringify([id,t?.model,t?.effort,t?.tier])
export function createDetection(start=execute){
  let active,last,received=0
  const stop=()=>{if(active&&!active.control.signal.aborted)active.control.abort()}
  return {
    get busy(){return !!active},
    async close(){stop();await active?.done},
    read(id,file,cmd,allowed=true){
      let t=null
      try{if(allowed&&id&&file)t=target(file)}catch{}
      const key=signature(id,t)
      if(active&&active.key!==key)stop()
      if(Number.isSafeInteger(cmd?.seq)&&cmd.seq>received){
        received=cmd.seq
        if(cmd.action==='stop')stop()
        // Re-read local settings and require an exact match. Do not accept a
        // prompt, executable, path or arbitrary model from the page.
        if(cmd.action==='start'&&!active&&t&&Number.isSafeInteger(cmd.expires)&&cmd.expires>Date.now()&&signature(cmd.id,cmd.target)===key){
          const control=new AbortController()
          const job=active={key,control,started:Date.now(),step:0}
          job.done=Promise.resolve().then(()=>start(t,control.signal,n=>job.step=n))
            .catch(()=>({error:'error'})).then(out=>{
              last={key,started:job.started,seconds:Math.round((Date.now()-job.started)/1000),
                ...(control.signal.aborted?{error:'cancelled'}:out)}
              active=null
            })
        }
      }
      const job=active||last
      const summary=job?.key===key?{started:job.started,step:job.step,seconds:job.seconds,
        error:job.error,result:job.result,busy:!!active}:null
      return {id,target:t,job:summary,received}
    }
  }
}
