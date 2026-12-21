// Derived from stats.mjs, citizenll/codex-powertools v0.6.1 (MIT).
// Return counters only, never local paths or message bodies.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { Worker } from 'node:worker_threads'
import { billing,priceSetting,sessionLines } from './session-lines.mjs'

const root=path.resolve(process.env.CODEX_HOME || path.join(os.homedir(),'.codex'),'sessions')
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i
export function locate(id,day) {
  if(typeof id!=='string'||!uuid.test(id)) return
  const date=new Date(parseInt(id.replaceAll('-','').slice(0,12),16))
  const days=new Set([0,1,-1].map(n=>new Date(+date+n*86400000).toISOString().slice(0,10).replaceAll('-','/')))
  if(typeof day==='string' && /^\d{4}\/\d{2}\/\d{2}$/.test(day)) days.add(day)
  for(const name of days) {
    const dir=path.join(root,name)
    if(!fs.existsSync(dir)) continue
    const entry=fs.readdirSync(dir,{withFileTypes:true}).find(e=>e.isFile() && e.name.startsWith('rollout-') && e.name.endsWith(id+'.jsonl'))
    if(!entry) continue
    const real=fs.realpathSync(path.join(dir,entry.name))
    if(real.startsWith(fs.realpathSync(root)+path.sep)) return real
  }
}
// Opt-in footer. Resolve the context band per request, before accumulating
// token counts. A long turn can consist entirely of short-context requests.
function addRoundUsage(round,model,u,limit,p,setting){
  const valid=typeof model==='string'&&/^[\w.:-]{1,90}$/.test(model)
  const name=valid?model:'',long=u.input_tokens>limit
  const {tier,cached,written,w30=0,w12=0,invalidWrites}=billing(name,p,u,setting)
  if(invalidWrites||![u.input_tokens,u.output_tokens,cached,written].every(n=>Number.isSafeInteger(n)&&n>=0)||
      u.input_tokens<cached+written){
    round.incomplete=true
    return
  }
  const parts=round.parts??=[]
  let part=parts.find(x=>x.model===name&&x.long===long&&x.tier===tier)
  if(!part){
    part={model:name,long,tier,input:0,output:0,cached:0,written:0,w30:0,w12:0}
    parts.push(part)
  }
  part.input+=u.input_tokens;part.output+=u.output_tokens
  part.cached+=cached;part.written+=written
  part.w30+=w30;part.w12+=w12
}
export function stats(file,footerLimit=0){
  const seen=new Set(), running=new Set(), series=[]
  const rounds=[]
  let round,setting,turnModel
  let calls=0,errors=0,retries=0,steps=0,turns=0,compact=0,tools=0,elapsed=0,out=0,peak=null
  let quota,start=0,busy=0,priorTools=0,model,total,last,ttft,window=0,usage,legacyTotal=0,modern=false
  function toolTime(t){return tools+(busy?Math.max(0,t-busy):0)}
  function finish(t){tools=toolTime(t);running.clear();busy=0}
  for(const x of sessionLines(file)){
    let p=x.payload||{}
    const t=Date.parse(x.timestamp)
    if(x.type==='event_msg'&&p.type==='thread_settings_applied'){
      setting=priceSetting(p)
      turnModel=setting?.model
      continue
    }
    if(x.type==='turn_context'){
      turnModel=p.model
      if(p.service_tier!=null)setting=priceSetting(p)
      continue
    }
    if(x.type==='compacted'){compact++;continue}
    if(!Number.isFinite(t)) continue
    if(x.type==='response_item'){
      if(['function_call','custom_tool_call','web_search_call','local_shell_call','image_generation_call'].includes(p.type)) calls++
      if(p.call_id && ['function_call','custom_tool_call'].includes(p.type)){
        if(!running.size) busy=t
        running.add(p.call_id)
      }
      if(p.type?.endsWith('call_output') && running.delete(p.call_id) && !running.size) finish(t)
    }
    if(x.type==='event_msg'){
      if(p.quota)quota=p.quota
      if(p.model_context_window>0) window=p.model_context_window
      if(p.type==='token_count' && p.latest?.total_tokens>0){
        usage=p.latest
        if(!modern && (!p.cumulative?.total_tokens || p.cumulative.total_tokens!==legacyTotal)){
          legacyTotal=p.cumulative?.total_tokens
          p={...p,usage,thread_token_usage:p.cumulative}
        }
      }
      if(p.type==='error') errors++
      if(['retry','automatic_retry'].includes(p.type)) retries++
      if(p.type==='task_started'){
        finish(t);turns++;start=t;priorTools=tools
        round=p.turn?{key:p.turn,start:t,input:0,output:0,cached:0,requests:0}:null
      }
      if(['task_complete','turn_aborted'].includes(p.type)){
        finish(t);start=0
        if(p.type==='task_complete'){
          ttft=p.time_to_first_token_ms
          if(round&&(!p.turn||round.key===p.turn)){
            round.duration=p.duration??Math.max(0,t-round.start)
            rounds.push(round)
          }
        }
        round=null
      }
    }
    if(x.type==='token_usage_record')modern=true
    if(!p.usage||(p.response_id&&seen.has(p.response_id))) continue
    if(p.response_id)seen.add(p.response_id)
    model=p.model||model;total=p.thread_token_usage;last=usage=p.usage;steps++
    if(round){
      if(footerLimit>0)addRoundUsage(round,p.model||turnModel,last,footerLimit,p,setting)
      round.input+=last.input_tokens||0
      round.output+=last.output_tokens||0
      round.cached+=last.cached_input_tokens??last.input_tokens_details?.cached_tokens??0
      round.requests++
    }
    const ms=start?t-start-(toolTime(t)-priorTools):0
    const speed=ms>=100 && ms<3600000 && last.output_tokens>0?last.output_tokens*1000/ms:null
    if(speed!=null){elapsed+=ms;out+=last.output_tokens;peak=Math.max(peak||0,speed)}
    series.push({speed,cache:last.input_tokens>0?last.cached_input_tokens/last.input_tokens*100:null,tokens:last.output_tokens,t})
    start=t;priorTools=toolTime(t)
  }
  if(!last || !window) return null
  return {window,usage,quota,rounds:rounds.slice(-250),model:typeof model==='string'?model.slice(0,96):'',last:last.total_tokens,
    total:total?.total_tokens,output:total?.output_tokens,thought:total?.reasoning_output_tokens,
    turns,compact,tools,elapsed,ttft,steps,calls,errors,retries,avg:elapsed?out*1000/elapsed:null,peak,series:series.slice(-14)}
}

// Tokenizer weights live in a disposable worker, only on context popover requests.
export default function createBackend(){
  let worker,expiry,next=0
  const jobs=new Map()
  function stop(target){
    if(target!==worker || !worker)return
    const old=worker;worker=undefined
    clearTimeout(expiry)
    for (const resolve of jobs.values()) resolve(null)
    jobs.clear()
    void old.terminate()
  }
  function analyze(file){
    if(!worker) {
      const target=worker=new Worker(new URL('./classify.mjs',import.meta.url),{execArgv:[]})
      target.on('message',({key,value})=>{ jobs.get(key)?.(value);jobs.delete(key) })
      target.on('error',()=>stop(target))
      target.on('exit',()=>stop(target))
    }
    clearTimeout(expiry)
    const target=worker
    expiry=setTimeout(()=>stop(target),45000)
    expiry.unref()
    return new Promise(resolve=>{
      const key=++next
      jobs.set(key,resolve)
      target.postMessage({key,file})
    })
  }
  return {
    async inspect({id,day,kind}={}){
      try{
        const file=locate(id,day)
        if(!file) return null
        if(kind==='context') return {id,result:await analyze(file)}
        if(kind==='speed') return {id,result:stats(file)}
      }catch{}
      return null
    }
  }
}
