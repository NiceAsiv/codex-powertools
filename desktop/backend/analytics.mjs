// Only projected usage and timing fields cross the worker boundary.
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {createHash} from 'node:crypto'
import {parentPort,Worker,workerData} from 'node:worker_threads'
import {gzipSync,gunzipSync} from 'node:zlib'
import {pipeline} from 'node:stream/promises'
import {isDeepStrictEqual} from 'node:util'
import {billing,completeLines,eventOutcome,legacyKey,matchesLegacy,priceSetting,quota,requestMs,splitLines} from './session-lines.mjs'

const count=n=>Number.isSafeInteger(n)&&n>=0?n:null
const cleanModel=s=>typeof s==='string'&&/^[\w.:-]{1,90}$/.test(s)?s:'未知模型'
const hash=s=>createHash('sha256').update(s).digest('hex').slice(0,16)
const shortName=s=>path.win32.basename(s).replace(/[\x00-\x1f<>]/g,'').slice(0,60)||'其他项目'
function setProject(c,cwd){
  c.project=shortName(cwd)
  const key=path.win32.isAbsolute(cwd)&&!cwd.startsWith('/')?
    path.win32.normalize(cwd).replace(/[\\]+$/,'').toLowerCase():path.posix.normalize(cwd).replace(/\/+$/,'')
  c.projectKey=hash(key)
}
function turnModel(c,t,name){
  const model=cleanModel(name)
  if(c.models.at(-1)?.model!==model)c.models.push({t,model})
  c.model=model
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
    if(typeof p.cwd==='string')setProject(c,p.cwd)
    c.source=sessionSource(p)
    return
  }
  if(x.type==='turn_context'){
    if(p.model)turnModel(c,t,p.model)
    if(p.service_tier!=null)c.setting=priceSetting(p)
    if(!c.project&&typeof p.cwd==='string')setProject(c,p.cwd)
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
      if(c.setting)turnModel(c,t,c.setting.model)
      return
    }
    const q=quota(p.rate_limits,t)
    if(q)c.quota=q
    const {issue,turn,tool,id:resultId}=eventOutcome(c,p,t)
    const model=c.models.at(-1)?.model??c.model
    if(tool||turn&&turn!=='cancelled'){
      const kind=tool?'tool':'turn',key=resultId&&kind+'result-'+resultId
      if(!key||!c.seen.has(key)){
        if(key)c.seen.add(key)
        c.outcomes.push({t,model,kind,ok:(tool||turn)==='completed',id:key})
      }else c.metrics.duplicates++
    }
    if(issue){
      const {id,...fields}=issue,key=id&&issue.kind+'-'+id
      if(!key||!c.seen.has(key)){
        if(key)c.seen.add(key)
        c.rows.push({row:{t,model,...fields},id:key})
      }else{
        c.metrics.duplicates++
        if(fields.kind==='error'&&!fields.turnOnly){
          const previous=c.rows.findLast(v=>v.id===key)?.row
          if(previous?.turnOnly){delete previous.turnOnly;previous.reason=fields.reason}
        }
      }
    }
    if(p.type==='task_started'){
      c.start=t;c.first=null;c.tools.clear();c.pause=0
    }else if(['task_complete','turn_aborted','turn_failed','task_failed'].includes(p.type)){
      if(c.first&&count(p.time_to_first_token_ms)!=null)c.first.ttft=p.time_to_first_token_ms
      c.start=0;c.first=null
    }
    if(p.type!=='token_count')return
    u=p.info?.last_token_usage
    const total=count(p.info?.total_token_usage?.total_tokens)
    // Modern Codex writes both a request record and a turn summary. Never charge both.
    if(!u||!total||total===c.total)return
    c.total=total
    if(c.modern)return
    id=legacyKey(total,u)
  }else if(x.type==='token_usage_record'){
    u=p.usage
    if(!u){c.metrics.malformed++;return}
    id=typeof p.response_id==='string'&&p.response_id?hash(p.response_id):null
    if(p.model)c.model=cleanModel(p.model)
  }else return
  if(id&&c.seen.has(id)){c.metrics.duplicates++;return}
  const input=count(u.input_tokens),output=count(u.output_tokens)
  if(input===null||output===null){c.metrics.malformed++;return}
  if(input+output===0)return
  if(id)c.seen.add(id)
  const pricing=billing(c.model,p.type==='token_count'?{service_tier:p.service_tier??p.info?.service_tier}:p,u,c.setting)
  if(x.type==='token_usage_record'){
    const old=c.rows[c.lastLegacy]
    c.modern=true
    delete c.lastLegacy
    if(old&&matchesLegacy({...old.row,cumulative:c.legacyTotal,turn:c.legacyTurn},t,u,p.thread_token_usage?.total_tokens,c.activeTurn)){
      // Upgrade in place, preserving the original timing and TTFT pointer.
      const {ms,ttft,previousHit,alert}=old.row
      const row={t,model:c.model,input,output,...pricing,total:old.row.total,ms}
      if(ttft!=null)row.ttft=ttft
      if(alert)Object.assign(row,{previousHit,alert})
      if(c.first===old.row)c.first=row
      old.row=row;old.id=id
      c.metrics.duplicates++
      return
    }
  }else{
    c.lastLegacy=c.rows.length;c.legacyTurn=c.activeTurn;c.legacyTotal=c.total
  }
  const elapsed=c.start?t-c.start-c.pause-(c.tools.size?t-c.busy:0):0
  const row={t,model:c.model,input,output,...pricing,total:count(u.total_tokens)??input+output,
    ms:requestMs(elapsed,output)}
  if(output&&elapsed>0&&!row.ms){
    c.metrics.excludedTiming++
    if(output>elapsed)c.metrics.anomalies++
  }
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
    const id=e.name.match(/^rollout-.*[-_]([a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12})\.jsonl(?:\.zst)?$/i)?.[1]
    const compressed=/\.zst$/i.test(e.name)
    if(id&&!(compressed&&fs.existsSync(file.slice(0,-4))))yield {file,id,compressed}
  }
}
// Recent Codex builds write network recovery only to the rolling diagnostic
// database. Read metadata in the history worker, never the log body. Keep the
// cursor in memory so expired records aren't copied into the persistent index.
function transportEvents(dir,cache){
  const file=path.join(path.dirname(dir),'logs_2.sqlite')
  let db
  try{
    if(!fs.lstatSync(file).isFile())return null
    const {DatabaseSync}=process.getBuiltinModule('node:sqlite')
    db=new DatabaseSync(file,{readOnly:true})
    db.exec('PRAGMA query_only=ON; BEGIN')
    const lo=db.prepare('SELECT min(id) AS n FROM logs').get().n
    const hi=db.prepare('SELECT max(id) AS n FROM logs').get().n
    const prev=cache.transport
    const keep=prev&&hi>=prev.hi&&lo>=prev.lo&&lo<=prev.hi
    if(keep&&prev.hi===hi&&prev.lo===lo)return prev.groups
    const rows=keep?prev.rows.filter(r=>r.id>=lo):[]
    const added=db.prepare(`SELECT id, ts, ts_nanos, thread_id, target FROM logs
      WHERE id>? AND thread_id IS NOT NULL AND
      ((level='WARN' AND target='codex_core::responses_retry') OR
       (level='ERROR' AND target='codex_api::endpoint::responses_websocket'))
      ORDER BY id`).iterate(keep?prev.hi:0)
    for(const r of added){
      if(!Number.isSafeInteger(r.ts)||typeof r.thread_id!=='string')continue
      rows.push({id:r.id,key:hash(r.thread_id),t:r.ts*1000+Math.floor((r.ts_nanos||0)/1e6),
        kind:r.target.endsWith('responses_retry')?'retry':'connection'})
    }
    const groups=new Map()
    for(const r of rows){
      if(!groups.has(r.key))groups.set(r.key,[])
      groups.get(r.key).push(r)
    }
    cache.transport={rows,groups,hi,lo}
    return groups
  }catch{
    delete cache.transport
    return null
  }finally{db?.close()}
}
// The WebSocket layer often logs a failure a millisecond before the core
// retries it. Pair one-to-one within a thread, keeping distinct attempts.
function networkRows(c,events){
  if(!events?.length)return []
  const local=c.rows.map(x=>x.row).filter(r=>r?.kind==='error'||r?.kind==='retry')
  const extra=[],links=[],retries=[]
  for(const e of events)(e.kind==='retry'?retries:links).push(e)
  const byTime=(a,b)=>a.t-b.t
  links.sort(byTime);retries.sort(byTime);local.sort(byTime)
  let link=0,record=0,model=0
  for(const retry of retries){
    while(link<links.length&&links[link].t<retry.t-250)extra.push(links[link++])
    if(link<links.length&&links[link].t<=retry.t+250){
      extra.push({...retry,paired:true})
      link++
    }else extra.push(retry)
  }
  while(link<links.length)extra.push(links[link++])
  const rows=[]
  for(const {t,kind,paired} of extra.sort(byTime)){
    while(record<local.length&&local[record].t<t-250)record++
    if(record<local.length&&local[record].t<=t+250&&
       (local[record].kind===kind||kind==='connection')){
      record++
      continue
    }
    while(model<c.models.length&&c.models[model].t<=t)model++
    rows.push({t,kind,model:c.models[model-1]?.model??'未知模型',
      reason:kind==='connection'||paired?'连接中断':'自动重试'})
  }
  return rows
}
const metrics=()=>({large:0,largeRecovered:0,skipped:0,malformed:0,duplicates:0,anomalies:0,excludedTiming:0})
function newSession(st,scope){
  return {pricing:2,issues:2,scope,models:[],offset:0,birth:st.birthtimeMs,source:'desktop',model:'未知模型',
    rows:[],outcomes:[],metrics:metrics(),prior:new Map(),tools:new Set(),seen:new Set(),pause:0}
}
function projectLine(c,line){
  if(line.large){
    c.metrics.large++
    if(!line.length){c.metrics.skipped++;return}
    c.metrics.largeRecovered++
  }
  if(!line.length)return
  const head=line.subarray(0,360).toString()
  // Fast path only for well-framed, unrelated events. Long trailing padding
  // is legal JSON. Fall through to the parser instead of reporting damage.
  if(!line.large&&!/token_usage_record|session_meta|turn_context|thread_settings_applied|task_started|task_complete|turn_aborted|turn_failed|task_failed|item_completed|token_count|rate_limits|error|retry|call|compacted/.test(head)&&
    (!head.trim()||head.includes('"type"')&&/\}\s*$/.test(line.subarray(-12).toString())))return
  let x
  try{x=JSON.parse(line.toString())}catch{c.metrics.malformed++;return}
  if(!x||!x.payload||!Number.isFinite(Date.parse(x.timestamp))){c.metrics.malformed++;return}
  project(c,x)
}
// Older rollouts are immutable Zstandard streams. Read one file at a time,
// retain at most 128 KiB of a split line and publish only complete projections.
export async function indexCompressed(pending,cache){
  const {createZstdDecompress}=process.getBuiltinModule('node:zlib')
  for(const {file,key,st} of pending.reverse()){
    const c=newSession(st,key)
    const state={}
    let size=0
    try{
      const decoder=createZstdDecompress({chunkSize:256*1024})
      await pipeline(fs.createReadStream(file,{highWaterMark:256*1024}),decoder,async chunks=>{
        for await(const chunk of chunks){
          size+=chunk.length
          if(size>1024*1024*1024)throw Error('Oversized rollout')
          for(const line of splitLines(state,chunk))projectLine(c,line)
        }
      })
      for(const line of splitLines(state,Buffer.alloc(0),true))projectLine(c,line)
      const now=fs.lstatSync(file)
      if(!now.isFile()||now.ino!==st.ino||now.mtimeMs!==st.mtimeMs||now.size!==st.size)continue
      cache.set(key,{...c,mtime:st.mtimeMs,ino:st.ino,size:st.size,offset:st.size})
      cache.dirty=true
    }catch{
      // Skip this revision until the file changes or the worker is released.
      cache.badStreams??=new Map()
      cache.badStreams.set(key,st.mtimeMs)
    }
  }
}
export function scan(dir,selected,cache=new Map(),pending=[]){
  const rows=[],outcomes=[],sessions=[],seen=new Set(),keep=new Set()
  const integrity={files:0,compressed:0,incomplete:0,...metrics()}
  const network=transportEvents(dir,cache)
  let unreadable=0,latest,current
  const quotas={}
  if(fs.existsSync(dir))for(const {file,id,compressed} of logs(dir)){
    try{
      const st=fs.statSync(file)
      const key=hash(path.relative(dir,file))
      let c=cache.get(key)
      if(!c||c.birth!==st.birthtimeMs||c.ino!==st.ino||st.size<c.size||st.size===c.size&&st.mtimeMs!==c.mtime||compressed&&st.size!==c.size){
        if(compressed){
          if(cache.badStreams?.get(key)===st.mtimeMs)unreadable++
          else pending.push({file,key,st})
          continue
        }
        c=newSession(st,key)
      }else if(!c.source){
        c.source=migrateSource(file,c)
        delete c.cli
        cache.dirty=true
      }
      if(c.size!==st.size){
        cache.dirty=true
        cache.readBytes=(cache.readBytes||0)+st.size-c.offset
      }
      if(c.size!==st.size)for(const line of completeLines(file,c,st.size))projectLine(c,line)
      c.mtime=st.mtimeMs;c.size=st.size;c.ino=st.ino
      cache.set(key,c);keep.add(key)
      if(c.quota?.t>(latest?.t||0))latest=c.quota
      if(c.quota?.t>(quotas[c.source]?.t||0))quotas[c.source]=c.quota
      if(selected===id)current=c.quota
      integrity.files++
      if(compressed)integrity.compressed++
      else if(c.offset<c.size)integrity.incomplete++
      for(const k in c.metrics)integrity[k]+=c.metrics[k]
      const extra=networkRows(c,network?.get(hash(id)))
      if(!c.rows.length&&!extra.length&&!c.outcomes.length)continue
      const s=sessions.push({label:hash(id).slice(0,7),project:c.project||'其他项目',projectKey:c.projectKey,current:selected===id,source:c.source,cli:c.source==='cli'})-1
      if(extra.length){
        sessions[s].networkRetries=extra.filter(r=>r.kind==='retry').length
        sessions[s].connections=extra.length-sessions[s].networkRetries
        for(const r of extra)rows.push({...r,s})
      }
      for(const {id:key,...result} of c.outcomes){
        if(key&&seen.has(key)){integrity.duplicates++;continue}
        if(key)seen.add(key)
        outcomes.push({...result,s})
      }
      for(const item of c.rows){
        // Deduplicate replicated records in branched threads by response identity.
        if(item.id&&!item.id.startsWith('legacy-')){
          if(seen.has(item.id)){integrity.duplicates++;continue}
          seen.add(item.id)
        }
        rows.push({...(item.row||item),s})
      }
    }catch{unreadable++}
  }
  for(const k of cache.keys())if(!keep.has(k)){cache.delete(k);cache.dirty=true}
  rows.sort((a,b)=>b.t-a.t)
  outcomes.sort((a,b)=>b.t-a.t)
  return {rows,outcomes,integrity,sessions,quotas,quota:current||latest,currentQuota:!!current,
    pending:pending.length,networkAvailable:!!network,unreadable,omitted:0,at:Date.now()}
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
      if(c.pricing!==2||c.issues!==2||!c.metrics||!Array.isArray(c.outcomes)||!Array.isArray(c.models)||!Array.isArray(c.prior))continue
      c.prior=new Map(c.prior)
      c.tools=new Set(c.tools)
      c.seen=new Set(c.rows.concat(c.outcomes).map(v=>v.id).filter(Boolean))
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
function suffix(a,b){
  let n=0
  while(n<Math.min(a.length,b.length)&&isDeepStrictEqual(a.at(-1-n),b.at(-1-n)))n++
  return n
}
export function updateReport(next,previous,known){
  const {at,...projected}=next
  next.version=hash(JSON.stringify(projected))
  if(known===next.version)return {unchanged:true,at,version:known}
  if(!previous||previous.version!==known)return next
  const keep=suffix(previous.rows,next.rows)
  const keepOutcomes=suffix(previous.outcomes||[],next.outcomes||[])
  if(!keep&&!keepOutcomes)return next
  return {...next,base:known,keep,keepOutcomes,rows:next.rows.slice(0,next.rows.length-keep),
    outcomes:next.outcomes?.slice(0,next.outcomes.length-keepOutcomes)}
}
// Avoid delivering a multi-megabyte Runtime.evaluate script on first load.
// Small incremental updates and no-change replies stay on the cheap JSON path.
export function packReport(report){
  if((report.rows?.length||0)+(report.outcomes?.length||0)<1500)return report
  return {gzip:gzipSync(JSON.stringify(report),{level:1}).toString('base64')}
}
if(parentPort){
  const dir=path.resolve(process.env.CODEX_HOME||path.join(os.homedir(),'.codex'),'sessions')
  const file=workerData?.cacheDir&&path.join(workerData.cacheDir,'usage-v1-'+hash(dir)+'.gz')
  const cache=readIndex(file)
  let previous,indexing=false
  parentPort.on('message',({id,known})=>{
    const pending=[]
    const next=scan(dir,id,cache,pending)
    const reply=updateReport(next,previous,known)
    parentPort.postMessage(workerData?.compact?packReport(reply):reply)
    previous=next
    if(indexing)return
    writeIndex(file,cache)
    if(pending.length){
      indexing=true
      indexCompressed(pending,cache).finally(()=>{indexing=false;writeIndex(file,cache)})
    }
  })
}

// Scan on demand, off the status-bar path. Release the index after two minutes idle.
export function createHistory(cacheDir,compact=false){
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
      const w=worker=new Worker(new URL(import.meta.url),{execArgv:[],workerData:{cacheDir,compact}})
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
