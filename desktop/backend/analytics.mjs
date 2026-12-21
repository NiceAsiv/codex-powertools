// Only projected usage and timing fields cross the worker boundary.
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {createHash} from 'node:crypto'
import {parentPort,Worker,workerData} from 'node:worker_threads'
import {gzipSync,gunzipSync} from 'node:zlib'
import {isDeepStrictEqual} from 'node:util'
import {billing,completeLines,priceSetting,quota} from './session-lines.mjs'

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
// Agy dashboard.mjs, annotateCacheAnomalies (MIT). Codex input already
// includes cache reads. Keep only the previous sample per model in this log.
function checkCache(c,r){
  if(r.model==='未知模型'||r.input<2000||r.cached==null||r.cached>r.input)return
  const prev=c.prior.get(r.model),hit=r.cached*100/r.input
  if(prev&&r.t>=prev.t&&r.t-prev.t<=180000&&r.input>=Math.max(4000,.6*prev.input)){
    if(prev.cached>=4000&&prev.hit>=50){
      if(!r.cached)r.alert='缓存清空'
      else if(prev.hit-hit>=40&&hit<20&&r.cached<prev.cached/2)r.alert='命中骤降'
    }else if(!r.cached&&prev.seen&&(prev.alert||prev.input>=16000))r.alert='连续未命中'
    if(r.alert)r.previousHit=prev.hit
  }
  c.prior.set(r.model,{t:r.t,input:r.input,cached:r.cached,hit,seen:r.cached>0||!!prev?.seen,alert:!!r.alert})
}
function sessionSource(meta){
  const child=meta.source?.subagent
  if(child?.other==='guardian')return 'review'
  if(child)return 'agent'
  return meta.originator==='codex_cli_rs'||meta.source==='cli'?'cli':'desktop'
}
// Upgrade the previous counters in place. Only the first complete header is
// needed, never replay the conversation or move its incremental read cursor.
function migrateSource(file,c){
  const limit=Math.min(c.offset,131072)
  if(limit){
    const fd=fs.openSync(file,'r')
    try{
      const buffer=Buffer.alloc(limit),n=fs.readSync(fd,buffer,0,limit,0)
      const end=buffer.subarray(0,n).indexOf(10)
      if(end>0){
        let x
        try{x=JSON.parse(buffer.toString('utf8',0,end))}catch{}
        if(x?.type==='session_meta'&&x.payload)return sessionSource(x.payload)
      }
    }finally{fs.closeSync(fd)}
  }
  return c.cli?'cli':'desktop'
}
function project(c,x){
  const t=Date.parse(x.timestamp),p=x.payload
  if(x.type==='compacted'||x.type==='event_msg'&&p?.type==='context_compacted'){c.prior.clear();return}
  if(!p||!Number.isFinite(t))return
  if(x.type==='session_meta'){
    if(typeof p.cwd==='string')c.project=shortName(p.cwd)
    c.source=sessionSource(p)
    return
  }
  if(x.type==='turn_context'){
    if(p.model)c.model=cleanModel(p.model)
    if(p.service_tier!=null)c.setting=priceSetting(p)
    if(!c.project&&typeof p.cwd==='string')c.project=shortName(p.cwd)
    return
  }
  if(x.type==='response_item'){
    if(typeof p.call_id!=='string'||!p.call_id)return
    const call=hash(p.call_id)
    if(['function_call','custom_tool_call'].includes(p.type)){
      if(!c.tools.size)c.busy=t
      c.tools.add(call)
    }else if(p.type?.endsWith('call_output')&&c.tools.delete(call)&&!c.tools.size){
      c.pause+=t-c.busy
    }
    return
  }
  let u,id
  if(x.type==='event_msg'){
    if(p.type==='thread_settings_applied'){
      c.setting=priceSetting(p.thread_settings)
      if(c.setting)c.model=c.setting.model
      return
    }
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
  const pricing=billing(c.model,p.type==='token_count'?{service_tier:p.service_tier??p.info?.service_tier}:p,u,c.setting)
  const elapsed=c.start?t-c.start-c.pause-(c.tools.size?t-c.busy:0):0
  const row={t,model:c.model,input,output,...pricing,total:count(u.total_tokens)??input+output,
    ms:elapsed>=100&&elapsed<3600000?elapsed:null}
  checkCache(c,row)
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
  const quotas={}
  if(fs.existsSync(dir))for(const {file,id} of logs(dir)){
    try{
      const st=fs.statSync(file)
      const key=hash(path.relative(dir,file))
      let c=cache.get(key)
      if(!c||c.birth!==st.birthtimeMs||c.ino!==st.ino||st.size<c.size||st.size===c.size&&st.mtimeMs!==c.mtime){
        c={pricing:2,offset:0,birth:st.birthtimeMs,source:'desktop',model:'未知模型',rows:[],prior:new Map(),tools:new Set(),seen:new Set(),pause:0}
      }else if(!c.source){
        c.source=migrateSource(file,c)
        delete c.cli
        cache.dirty=true
      }
      if(c.size!==st.size){
        cache.dirty=true
        cache.readBytes=(cache.readBytes||0)+st.size-c.offset
      }
      if(c.size!==st.size)for(const line of completeLines(file,c,st.size)){
        const head=line.subarray(0,360).toString()
        if(!/token_usage_record|session_meta|turn_context|thread_settings_applied|task_started|task_complete|turn_aborted|token_count|rate_limits|error|retry|call|compacted/.test(head))continue
        if(line.length>131072){
          if(/"type"\s*:\s*"(?:context_)?compacted"/.test(head))c.prior.clear()
          const type=head.match(/"payload":\{"type":"([^"]+call_output)"/)?.[1]
          if(type)project(c,{type:'response_item',timestamp:head.match(/"timestamp":"([^"]+)"/)?.[1],payload:{type,call_id:head.match(/"call_id":"([^"]+)"/)?.[1]}})
          continue
        }
        let x
        try{x=JSON.parse(line.toString())}catch{continue}
        project(c,x)
      }
      c.mtime=st.mtimeMs;c.size=st.size;c.ino=st.ino
      cache.set(key,c);keep.add(key)
      if(c.quota?.t>(latest?.t||0))latest=c.quota
      if(c.quota?.t>(quotas[c.source]?.t||0))quotas[c.source]=c.quota
      if(selected===id)current=c.quota
      if(!c.rows.length)continue
      const s=sessions.push({label:hash(id).slice(0,7),project:c.project||'其他项目',current:selected===id,source:c.source,cli:c.source==='cli'})-1
      for(const item of c.rows){
        // Deduplicate replicated records in branched threads by response identity.
        if(item.id&&!item.id.startsWith('legacy-')){
          if(seen.has(item.id))continue
          seen.add(item.id)
        }
        rows.push({...(item.row||item),s})
      }
    }catch{unreadable++}
  }
  for(const k of cache.keys())if(!keep.has(k)){cache.delete(k);cache.dirty=true}
  rows.sort((a,b)=>b.t-a.t)
  const limit=60000
  return {rows:rows.slice(0,limit),sessions,quotas,quota:current||latest,currentQuota:!!current,
    unreadable,omitted:Math.max(0,rows.length-limit),at:Date.now()}
}

// Cache projected counters and byte offsets only. No raw file names, tool IDs,
// prompts, responses or account details. A corrupt or stale cache is disposable.
export function readIndex(file){
  const cache=new Map()
  if(!file)return cache
  try{
    const packed=fs.readFileSync(file)
    const json=gunzipSync(packed,{maxOutputLength:64*1024*1024}).toString()
    if(json.slice(0,16)!==hash(json.slice(16)))return cache
    for(const [key,c] of JSON.parse(json.slice(16))){
      if(!Array.isArray(c.rows)||!Number.isSafeInteger(c.offset)||c.offset<0||c.offset>c.size)throw Error()
      // Rebuild pre-tier projections once. Further scans still read only appended bytes.
      if(c.pricing!==2||!Array.isArray(c.prior))continue
      c.prior=new Map(c.prior)
      c.tools=new Set(c.tools)
      c.seen=new Set(c.rows.map(v=>v.id).filter(Boolean))
      c.first=c.rows[c.first]?.row??null
      cache.set(key,c)
    }
  }catch{cache.clear()}
  return cache
}
export function writeIndex(file,cache){
  if(!file||!cache.dirty)return
  const tmp=file+'.'+process.pid+'.tmp'
  try{
    const json=JSON.stringify(Array.from(cache,([k,c])=>[k,{...c,prior:[...c.prior],tools:[...c.tools],seen:undefined,
      first:c.first?c.rows.findIndex(v=>v.row===c.first):-1}]))
    if(Buffer.byteLength(json)>64*1024*1024-16)return
    fs.mkdirSync(path.dirname(file),{recursive:true})
    fs.writeFileSync(tmp,gzipSync(hash(json)+json,{level:1}),{mode:0o600})
    fs.renameSync(tmp,file)
    cache.dirty=false
  }catch{try{fs.unlinkSync(tmp)}catch{}}
}
// Newest first. The suffix is normally unchanged. Late TTFT, removed sessions
// and reordered events are compared, not assumed to be append-only.
export function updateReport(next,previous,known){
  const {at,...projected}=next
  next.version=hash(JSON.stringify(projected))
  if(known===next.version)return {unchanged:true,at,version:known}
  if(!previous||previous.version!==known)return next
  let keep=0
  while(keep<Math.min(previous.rows.length,next.rows.length)&&
    isDeepStrictEqual(previous.rows.at(-keep-1),next.rows.at(-keep-1)))keep++
  return keep?{...next,base:known,keep,rows:next.rows.slice(0,next.rows.length-keep)}:next
}
if(parentPort){
  const dir=path.resolve(process.env.CODEX_HOME||path.join(os.homedir(),'.codex'),'sessions')
  const file=workerData?.cacheDir&&path.join(workerData.cacheDir,'usage-v1-'+hash(dir)+'.gz')
  const cache=readIndex(file)
  let previous
  parentPort.on('message',({id,known})=>{
    const next=scan(dir,id,cache)
    parentPort.postMessage(updateReport(next,previous,known))
    previous=next
    writeIndex(file,cache)
  })
}

// Scan on demand, off the status-bar path. Release the index after two minutes idle.
export function createHistory(cacheDir){
  let worker,expire,pending
  function release(w){
    if(!w||worker!==w)return
    worker=null;clearTimeout(expire)
    pending?.(null);pending=null
    void w.terminate()
  }
  return (id,known)=>new Promise(resolve=>{
    if(pending)return resolve(null)
    if(!worker){
      const w=worker=new Worker(new URL(import.meta.url),{execArgv:[],workerData:{cacheDir}})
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
    w.postMessage({id,known})
  })
}
