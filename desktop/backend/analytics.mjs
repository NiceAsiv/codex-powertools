// Only projected usage and timing fields cross the worker boundary.
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {createHash} from 'node:crypto'
import {parentPort,Worker} from 'node:worker_threads'
import {completeLines,quota} from './session-lines.mjs'

const count=n=>Number.isSafeInteger(n)&&n>=0?n:null
const cleanModel=s=>typeof s==='string'&&/^[\w.:-]{1,90}$/.test(s)?s:'未知模型'
const hash=s=>createHash('sha256').update(s).digest('hex').slice(0,16)
const shortName=s=>path.win32.basename(s).replace(/[\x00-\x1f<>]/g,'').slice(0,60)||'其他项目'
function issue(p){
  const message=String(p.message??p.error?.message??'')
  for(const [pattern,label] of [
    [/429|rate.limit|quota|usage.limit/i,'额度或频率限制'],[/timed?.?out|timeout/i,'请求超时'],
    [/401|403|unauthor/i,'认证或权限错误'],[/context.length|context.window/i,'上下文超限'],
    [/disconnect|network|stream|connection|EOF/i,'连接中断'],[/5\d\d\b|server.error/i,'服务端错误']
  ])if(pattern.test(message))return label
  return p.type.includes('retry')?'自动重试':'请求错误'
}
function project(c,x){
  const t=Date.parse(x.timestamp),p=x.payload
  if(!p||!Number.isFinite(t))return
  if(x.type==='session_meta'){
    if(typeof p.cwd==='string')c.project=shortName(p.cwd)
    c.cli=p.originator==='codex_cli_rs'||p.source==='cli'
    return
  }
  if(x.type==='turn_context'){
    if(p.model)c.model=cleanModel(p.model)
    if(!c.project&&typeof p.cwd==='string')c.project=shortName(p.cwd)
    return
  }
  if(x.type==='response_item'){
    if(!p.call_id)return
    if(['function_call','custom_tool_call'].includes(p.type)){
      if(!c.tools.size)c.busy=t
      c.tools.add(p.call_id)
    }else if(p.type?.endsWith('call_output')&&c.tools.delete(p.call_id)&&!c.tools.size){
      c.pause+=t-c.busy
    }
    return
  }
  let u,id
  if(x.type==='event_msg'){
    const q=quota(p.rate_limits,t)
    if(q)c.quota=q
    if(p.type==='task_started'){
      c.start=t;c.first=null;c.tools.clear();c.pause=0
    }else if(p.type==='task_complete'||p.type==='turn_aborted'){
      if(c.first&&count(p.time_to_first_token_ms)!=null)c.first.ttft=p.time_to_first_token_ms
      c.start=0;c.first=null
    }else if(['error','stream_error','retry','automatic_retry'].includes(p.type)){
      c.rows.push({t,model:c.model,kind:p.type.includes('retry')?'retry':'error',reason:issue(p)})
    }
    if(p.type!=='token_count')return
    u=p.info?.last_token_usage
    const total=count(p.info?.total_token_usage?.total_tokens)
    // Modern Codex writes both a request record and a turn summary. Never charge both.
    if(!u||!total||total===c.total)return
    c.total=total
    if(c.modern)return
    id='legacy-'+total
  }else if(x.type==='token_usage_record'){
    u=p.usage
    if(!u)return
    c.modern=true
    id=typeof p.response_id==='string'&&p.response_id?hash(p.response_id):null
    if(p.model)c.model=cleanModel(p.model)
  }else return
  if(id&&c.seen.has(id))return
  const input=count(u.input_tokens),output=count(u.output_tokens)
  if(input===null||output===null||input+output===0)return
  if(id)c.seen.add(id)
  const cached=count(u.cached_input_tokens),written=count(u.cache_write_input_tokens)
  const elapsed=c.start?t-c.start-c.pause-(c.tools.size?t-c.busy:0):0
  const row={t,model:c.model,input,output,cached,written,total:count(u.total_tokens)??input+output,
    ms:elapsed>=100&&elapsed<3600000?elapsed:null}
  if(!c.first)c.first=row
  c.rows.push({row,id})
  c.start=t;c.pause=0
  if(c.tools.size)c.busy=t
}
function* logs(dir,level=0){
  for(const e of fs.readdirSync(dir,{withFileTypes:true})){
    if(e.isSymbolicLink())continue
    const file=path.join(dir,e.name)
    if(level<3&&e.isDirectory()&&(level?/^\d\d$/:/^\d{4}$/).test(e.name))yield* logs(file,level+1)
    if(level!==3||!e.isFile())continue
    const id=e.name.match(/^rollout-.*[-_]([a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12})\.jsonl$/i)?.[1]
    if(id)yield {file,id}
  }
}
export function scan(dir,selected,cache=new Map()){
  const rows=[],sessions=[],seen=new Set(),keep=new Set()
  let unreadable=0,latest,current
  if(fs.existsSync(dir))for(const {file,id} of logs(dir)){
    try{
      const st=fs.statSync(file)
      let c=cache.get(file)
      if(!c||c.birth!==st.birthtimeMs||st.size<c.offset||st.size===c.offset&&st.mtimeMs!==c.mtime){
        c={offset:0,birth:st.birthtimeMs,model:'未知模型',rows:[],tools:new Set(),seen:new Set(),pause:0}
      }
      for(const line of completeLines(file,c,st.size)){
        const head=line.subarray(0,360).toString()
        if(!/token_usage_record|session_meta|turn_context|task_started|task_complete|turn_aborted|token_count|rate_limits|error|retry|call/.test(head))continue
        if(line.length>131072){
          const type=head.match(/"payload":\{"type":"([^"]+call_output)"/)?.[1]
          if(type)project(c,{type:'response_item',timestamp:head.match(/"timestamp":"([^"]+)"/)?.[1],payload:{type,call_id:head.match(/"call_id":"([^"]+)"/)?.[1]}})
          continue
        }
        let x
        try{x=JSON.parse(line.toString())}catch{continue}
        project(c,x)
      }
      c.mtime=st.mtimeMs
      cache.set(file,c);keep.add(file)
      if(c.quota?.t>(latest?.t||0))latest=c.quota
      if(selected===id)current=c.quota
      if(!c.rows.length)continue
      const s=sessions.push({label:hash(id).slice(0,7),project:c.project||'其他项目',current:selected===id,cli:!!c.cli})-1
      for(const item of c.rows){
        // Deduplicate replicated records in branched threads by response identity.
        if(item.id&&!item.id.startsWith('legacy-')){
          if(seen.has(item.id))continue
          seen.add(item.id)
        }
        rows.push({...(item.row||item),s})
      }
    }catch{unreadable++;cache.delete(file)}
  }
  for(const k of cache.keys())if(!keep.has(k))cache.delete(k)
  rows.sort((a,b)=>b.t-a.t)
  const limit=60000
  return {rows:rows.slice(0,limit),sessions,quota:current||latest,currentQuota:!!current,
    unreadable,omitted:Math.max(0,rows.length-limit),at:Date.now()}
}

if(parentPort){
  const cache=new Map()
  const dir=path.resolve(process.env.CODEX_HOME||path.join(os.homedir(),'.codex'),'sessions')
  parentPort.on('message',id=>parentPort.postMessage(scan(dir,id,cache)))
}

// Scan on demand, off the status-bar path. Release the index after two minutes idle.
export function createHistory(){
  let worker,expire,pending
  function release(w){
    if(!w||worker!==w)return
    worker=null;clearTimeout(expire)
    pending?.(null);pending=null
    void w.terminate()
  }
  return id=>new Promise(resolve=>{
    if(pending)return resolve(null)
    if(!worker){
      const w=worker=new Worker(new URL(import.meta.url),{execArgv:[]})
      w.on('error',()=>release(w))
      w.on('exit',()=>release(w))
      w.on('message',report=>{
        if(w!==worker)return
        pending?.(report);pending=null
        clearTimeout(expire);expire=setTimeout(()=>release(w),120000).unref()
      })
    }
    clearTimeout(expire)
    const w=worker
    expire=setTimeout(()=>release(w),60000).unref()
    pending=resolve
    w.postMessage(id)
  })
}
