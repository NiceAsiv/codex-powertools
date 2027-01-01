// Derived from stats.mjs, citizenll/codex-powertools v0.6.1 (MIT).
// Return counters only, never local paths or message bodies.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { Worker } from 'node:worker_threads'
import { billing,measureReply,priceSetting,requestMs,sessionStats } from './session-lines.mjs'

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
function replyStats(replies){
  let tokens=0,ms=0
  for(const r of replies){tokens+=r.tokens;ms+=r.ms}
  const rates=replies.map(r=>r.speed).sort((a,b)=>a-b),count=rates.length
  return {count,avg:ms?tokens*1000/ms:null,peak:rates.at(-1)??null,
    p95:count>=20?rates[Math.ceil(count*.95)-1]:null,series:replies.slice(-14)}
}
export function stats(file,footerLimit=0){
  return sessionStats(file,footerLimit,createStats)
}
function createStats(footerLimit){
  const seen=new Set(), running=new Set(), series=[]
  const replies=[],outcomes=new Set(),issues=new Map()
  let toolFailures=0,toolSuccesses=0,completedTurns=0,failedTurns=0,cancelledTurns=0,turnErrors=0,rejectedTimings=0
  let turn,item,matched,lastTurnEnd,mixed=false
  const rounds=[]
  let round,setting,turnModel
  let calls=0,errors=0,retries=0,steps=0,turns=0,compact=0,tools=0,elapsed=0,out=0,peak=null
  let quota,start=0,busy=0,priorTools=0,model,last,ttft,window=0,usage
  let total=0,output=0,thought=0
  function toolTime(t){return tools+(busy?Math.max(0,t-busy):0)}
  function finish(t){tools=toolTime(t);running.clear();busy=0}
  function add(x){
    let p=x.payload||{}
    const t=Date.parse(x.timestamp)
    if(x.type==='event_msg'&&p.type==='thread_settings_applied'){
      setting=priceSetting(p)
      turnModel=setting?.model
      return
    }
    if(x.type==='turn_context'){
      turnModel=p.model
      if(p.service_tier!=null)setting=priceSetting(p)
      return
    }
    if(x.type==='compacted'){compact++;item=matched=null;mixed=true;return}
    if(!Number.isFinite(t)) return
    if(x.type==='response_item'){
      if(p.type?.endsWith('_call')){mixed=true;matched=null}
      if(['function_call','custom_tool_call','web_search_call','local_shell_call','image_generation_call'].includes(p.type)) calls++
      if(p.call_id && ['function_call','custom_tool_call'].includes(p.type)){
        if(!running.size) busy=t
        running.add(p.call_id)
      }
      if(p.type?.endsWith('call_output') && running.delete(p.call_id) && !running.size) finish(t)
    }
    if(x.type==='event_msg'){
      if(p.type==='context_compacted'){item=matched=null;mixed=true;return}
      if(p.quota)quota=p.quota
      if(p.model_context_window>0) window=p.model_context_window
      if(p.type==='token_count' && p.latest?.total_tokens>0){
        usage=p.latest
        if(p.legacy&&!p.mirrored)p={...p,usage,thread_token_usage:p.cumulative}
      }
      const resultId=p.outcomeId&&(p.tool?'tool-':'turn-')+p.outcomeId
      if(p.tool){
        if(resultId&&outcomes.has(resultId))return
        if(resultId)outcomes.add(resultId)
        if(p.tool==='failed')toolFailures++
        else toolSuccesses++
        return
      }
      if(p.issue){
        const {kind,id,turnOnly}=p.issue
        const key=id&&kind+id
        if(!key||!issues.has(key)){
          if(key)issues.set(key,turnOnly)
          if(kind==='retry')retries++
          else if(turnOnly)turnErrors++
          else errors++
        }else if(!turnOnly&&issues.get(key)){
          // A delayed explicit error supersedes a terminal-only marker.
          issues.set(key,false)
          turnErrors--;errors++
        }
        item=matched=null;mixed=true
      }
      if(p.type==='task_started'){
        finish(t);turns++;start=t;priorTools=tools
        turn=p.turn;item=matched=null;mixed=false
        round=turn?{key:turn.slice(-12),start:t,input:0,output:0,cached:0,requests:0}:null
      }
      if(p.type==='item_completed'){
        if(item||running.size||!turn||turn!==p.turn||p.begin<start||p.end>t)mixed=true
        item=p;matched=null
      }
      if(p.outcome){
        const duplicate=resultId&&outcomes.has(resultId)
        if(resultId)outcomes.add(resultId)
        if(!duplicate){
          if(p.outcome==='completed')completedTurns++
          else if(p.outcome==='failed')failedTurns++
          else cancelledTurns++
        }
        if(turn&&p.turn&&turn!==p.turn)return
        if(!duplicate)lastTurnEnd=t
        finish(t);start=0
        if(p.outcome==='completed'&&!duplicate){
          ttft=p.time_to_first_token_ms
          // Commit only once the turn is complete. Tool requests and cancelled
          // or partially written turns must leave the last good sample alone.
          if(matched&&turn===p.turn&&t>=matched.t)replies.push(matched)
          if(round&&(!p.turn||turn===p.turn)){
            round.duration=p.duration??Math.max(0,t-round.start)
            if(rounds.length===250)rounds.shift()
            rounds.push(round)
          }
        }
        round=turn=item=matched=null;mixed=false
      }
    }
    if(!p.usage||(p.response_id&&seen.has(p.response_id))) return
    if(p.response_id)seen.add(p.response_id)
    model=p.model||model;last=usage=p.usage;steps++
    // A restored thread can rewind its cumulative counter. Keep the same
    // historical usage as the dashboard, independent of the current context.
    total+=last.total_tokens
    output+=last.output_tokens
    if(!Number.isSafeInteger(last.reasoning_output_tokens)||last.reasoning_output_tokens<0)thought=null
    else if(thought!==null)thought+=last.reasoning_output_tokens
    if(round){
      if(footerLimit>0)addRoundUsage(round,p.model||turnModel,last,footerLimit,p,setting)
      round.input+=last.input_tokens||0
      round.output+=last.output_tokens||0
      round.cached+=last.cached_input_tokens??last.input_tokens_details?.cached_tokens??0
      round.requests++
    }
    const at=p.usageAt??t
    const ms=start?at-start-(toolTime(at)-priorTools):0
    const speed=requestMs(ms,last.output_tokens)?last.output_tokens*1000/ms:null
    if(speed!=null){elapsed+=ms;out+=last.output_tokens;peak=Math.max(peak||0,speed)}
    else if(ms>0&&last.output_tokens>0)rejectedTimings++
    const cached=last.cached_input_tokens??last.input_tokens_details?.cached_tokens
    const cache=last.input_tokens>0&&Number.isSafeInteger(cached)&&cached>=0&&cached<=last.input_tokens?cached/last.input_tokens*100:null
    if(series.length===14)series.shift()
    series.push({speed,cache,tokens:last.output_tokens,t})
    matched=item&&!mixed&&x.type==='token_usage_record'&&p.turn===turn&&typeof p.response_id==='string'&&p.response_id
      ?measureReply(item,last,t):null
    if(matched){
      matched.cache=cache
      const name=p.model||turnModel
      matched.model=typeof name==='string'?name.slice(0,96):''
    }
    item=null;mixed=false
    start=at;priorTools=toolTime(at)
  }
  function snapshot(){
    if(!last || !window) return null
    return {window,usage,quota,rounds:rounds.slice(),model:typeof model==='string'?model.slice(0,96):'',last:last.total_tokens,
      total,output,thought,
      turns,completedTurns,failedTurns,cancelledTurns,compact,tools,elapsed,ttft,steps,calls,errors,turnErrors,retries,
      toolSuccesses,toolFailures,rejectedTimings,avg:elapsed?out*1000/elapsed:null,peak,series:series.slice(),
      lastTurnEnd,body:replyStats(replies)}
  }
  return {add,snapshot}
}

// Tokenizer weights live in a disposable worker, only on context popover requests.
export default function createBackend(){
  let worker,expiry,next=0,active=false
  const jobs=new Map()
  function stop(target){
    if(target!==worker || !worker)return
    const old=worker;worker=undefined
    clearTimeout(expiry)
    for (const resolve of jobs.values()) resolve(null)
    jobs.clear()
    void old.terminate()
  }
  function schedule(target){
    clearTimeout(expiry)
    expiry=setTimeout(()=>stop(target),active||jobs.size?45000:8000).unref()
  }
  function analyze(file){
    if(!worker) {
      const target=worker=new Worker(new URL('./classify.mjs',import.meta.url),{execArgv:[]})
      target.on('message',({key,value})=>{
        if(target!==worker)return
        jobs.get(key)?.(value);jobs.delete(key)
        if(!jobs.size)schedule(target)
      })
      target.on('error',()=>stop(target))
      target.on('exit',()=>stop(target))
    }
    const target=worker
    return new Promise(resolve=>{
      const key=++next
      jobs.set(key,resolve)
      schedule(target)
      target.postMessage({key,file})
    })
  }
  return {
    setActive(value){
      if(active===value)return
      active=value
      if(worker&&!jobs.size)schedule(worker)
    },
    close(){stop(worker)},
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
