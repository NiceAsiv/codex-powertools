// Adapted from citizenll/codex-powertools 0.6.1. See ../licenses.
import fs from 'node:fs'
import {createHash} from 'node:crypto'
// Cache only usage records and timing fields. Never retain conversation bodies.
const count=n=>Number.isSafeInteger(n)&&n>=0?n:null
const issueId=value=>typeof value==='string'&&value.length>0?
  createHash('sha256').update(value).digest('hex').slice(0,16):undefined
const toolFailures={CommandExecution:'命令失败',McpToolCall:'MCP 工具失败',FileChange:'文件修改失败',
  DynamicToolCall:'动态工具失败',ImageGeneration:'图像生成失败',WebSearch:'搜索失败'}
const terminal=new Set(['task_complete','turn_aborted','task_failed','turn_failed'])
// Request intervals can include queueing and batching. Keep usage intact but
// drop implausible timing samples from throughput statistics.
export function requestMs(elapsed,output){
  return elapsed>=500&&elapsed<3600000&&count(output)>0&&output<=elapsed?elapsed:null
}
// Project only the timing of a visible item. Both the current thread and
// the history index require a matching request and a successful turn.
export function replyItem(p){
  return {final:p.item.phase==='final_answer',tokens:count(p.content_token_count),
    begin:count(p.started_at_ms),end:count(p.completed_at_ms)}
}
export function measureReply(item,usage,t){
  if(!item?.final||item.begin==null||item.end==null||item.tokens<32)return
  const ms=item.end-item.begin
  if(!requestMs(ms,item.tokens)||t<item.end||t-item.end>1000)return
  const reasoning=usage.reasoning_output_tokens??usage.output_tokens_details?.reasoning_tokens??0
  if(count(usage.output_tokens)==null||count(reasoning)==null||item.tokens>usage.output_tokens-reasoning)return
  return {speed:item.tokens*1000/ms,tokens:item.tokens,ms,t:item.end}
}
// Rollbacks can replay a historical cumulative snapshot and then diverge.
// Identical totals on two paths need not describe the same usage.
export const legacyKey=(total,u)=>'legacy-'+total+'-'+count(u.input_tokens)+'-'+count(u.output_tokens)
// A legacy usage snapshot can be emitted just before the first detailed
// usage record in a mixed log. Never collapse two distinct detailed records.
export function matchesLegacy(previous,t,usage,cumulative,turn){
  if(!previous||!usage||t<previous.t||t-previous.t>2000||
     previous.turn&&turn&&previous.turn!==turn||
     previous.cumulative!=null&&cumulative!=null&&previous.cumulative!==cumulative)return false
  return previous.input===usage.input_tokens&&previous.output===usage.output_tokens&&
    previous.total===(usage.total_tokens??usage.input_tokens+usage.output_tokens)
}
function reasonOf(p,retry){
  const error=p.error??p
  const message=[typeof error==='string'?error:error.message,error.codex_error_info,error.code,error.status_code,p.message]
    .filter(v=>typeof v==='string'||typeof v==='number').join(' ')
  for(const [pattern,label] of [
    [/\b429\b|rate.?limit|quota|usage.?limit/i,'额度或频率限制'],[/timed?.?out/i,'请求超时'],
    [/\b40[13]\b|unauthor/i,'认证或权限错误'],[/context.?length|context.?window/i,'上下文超限'],
    [/\b5\d\d\b|server.?(error|overload)|internal.?error/i,'服务端错误'],[/disconnect|network|stream|connection|EOF/i,'连接中断']
  ])if(pattern.test(message))return label
  return retry?'自动重试':'请求错误'
}
// Only structured failure signals qualify. A command can fail during a
// successful turn. Never infer status from a prompt, command or tool output.
export function projectIssue(p,activeTurn){
  if(p.type==='item_completed'){
    const i=p.item
    if(i?.status!=='failed'||!Object.hasOwn(toolFailures,i.type))return
    const row={kind:'tool',reason:toolFailures[i.type],id:issueId(i.id)}
    if(i.type==='CommandExecution'&&Number.isSafeInteger(i.exit_code))row.exit=i.exit_code
    return row
  }
  if(terminal.has(p.type)&&['cancelled','canceled','interrupted'].includes(p.status))return
  const retry=!terminal.has(p.type)&&(p.type==='retry'||p.type==='automatic_retry'||p.will_retry===true||p.willRetry===true)
  if(!['error','stream_error','retry','automatic_retry','turn_failed','task_failed'].includes(p.type)&&
     !(p.type==='task_complete'&&(p.error||p.status==='failed'))&&
     !(p.type==='turn_aborted'&&['error','failed'].includes(p.reason)))return
  const row={kind:retry?'retry':'error',reason:reasonOf(p,retry),
    id:retry?issueId(p.event_id):issueId(p.turn_id)??activeTurn}
  if(terminal.has(p.type))row.turnOnly=true
  return row
}
// A failed turn often repeats the request error on its terminal event.
// Give both the same key. Keep only hashes in the incremental file cursor.
export function eventOutcome(c,p,t){
  if(p.type==='task_started')c.activeTurn=issueId(p.turn_id)??issueId('start-'+(c.scope||'')+'-'+t)
  const issue=projectIssue(p,c.activeTurn)
  if(p.type==='item_completed'){
    const i=p.item
    if(i&&Object.hasOwn(toolFailures,i.type)&&['completed','failed'].includes(i.status)){
      return {issue,tool:i.status,id:issue?.id??issueId(i.id)}
    }
  }
  if(terminal.has(p.type)){
    const id=issue?.id??issueId(p.turn_id)??c.activeTurn
    const cancelled=p.type==='turn_aborted'||['cancelled','canceled','interrupted'].includes(p.status)
    const turn=issue?'failed':cancelled?'cancelled':'completed'
    c.activeTurn=undefined
    return {id,turn,issue}
  }
  return {issue}
}
// Reuse one validated ID across all requests in the same turn.
export const validTurn=id=>typeof id==='string'&&/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id)
function turnId(cursor,id){
  if(!id)return null
  if(id===cursor.turn)return cursor.turn
  if(!validTurn(id))return null
  cursor.turn=id
  return id
}
function tierOf(value){
  switch(value){
    case 'priority':case 'fast':return 'fast'
    case 'batch':case 'flex':case 'ultrafast':return value
    case 'default':case 'standard':return 'standard'
    case undefined:case null:case 'auto':return null
    default:return 'unknown'
  }
}
export function priceSetting(p){
  const model=p?.model
  return typeof model==='string'&&/^[\w.:-]{1,90}$/.test(model)?{model,tier:tierOf(p.service_tier)}:null
}
// A response may be served at a different tier from the session preference.
// A setting never prices a different model (for example an automatic review).
export function billing(model,p,u,setting){
  const requested=p.service_tier??u.service_tier
  const actual=tierOf(requested)
  const inherited=requested==null&&setting?.model===model?setting?.tier:null
  const tier=actual??inherited??'standard'
  const tierSource=actual?'request':inherited?'session':'assumed'
  const detail=u.input_tokens_details
  const cached=count(u.cached_input_tokens??detail?.cached_tokens)
  const split=detail?.cache_write_tokens_details??u.cache_write_tokens_details
  const total=u.cache_write_input_tokens??detail?.cache_write_tokens??u.cache_write_tokens
  const w30=count(split?.ttl_30m_tokens??0),w12=count(split?.ttl_12h_tokens??0)
  const written=count(total??(w30+w12))
  const result={tier,tierSource,cached,written}
  if(split!=null){
    if(w30==null||w12==null||w30+w12!==written)result.invalidWrites=true
    else if(written>0)Object.assign(result,{w30,w12})
  }
  if(written==null)result.invalidWrites=true
  return result
}
export function quota(limits,t){
  if(!limits||!Number.isFinite(t))return
  const windows=[limits.primary,limits.secondary].flatMap(w=>{
    if(!w||!count(w.window_minutes)||!Number.isFinite(w.used_percent)||w.used_percent<0)return []
    return [{min:w.window_minutes,used:Math.min(100,w.used_percent),reset:count(w.resets_at)*1000||null}]
  })
  if(!windows.length)return
  const plan=limits.plan_type
  return {t,plan:typeof plan==='string'&&/^[a-z_-]{1,24}$/i.test(plan)?plan:'',windows}
}
const cursors=new Map()
function usageOf(u){
 if(count(u?.input_tokens)==null||count(u.output_tokens)==null||!u.input_tokens&&!u.output_tokens)return
 const {input_tokens,output_tokens,service_tier,cache_write_input_tokens,cache_write_tokens,cache_write_tokens_details}=u
 const input=u.input_tokens_details
 return {input_tokens,output_tokens,service_tier,cache_write_input_tokens,
   total_tokens:count(u.total_tokens)??input_tokens+output_tokens,
   cached_input_tokens:u.cached_input_tokens??input?.cached_tokens,
   cache_write_tokens:cache_write_tokens??input?.cache_write_tokens,
   cache_write_tokens_details:cache_write_tokens_details??input?.cache_write_tokens_details,
   reasoning_output_tokens:u.reasoning_output_tokens??u.output_tokens_details?.reasoning_tokens}
}
// Keep only the running summary and deduplication keys between reads.
// Dubias can read the latest settings from the same cursor.
function refresh(file,limit,create){
 const st=fs.statSync(file)
 let cursor=cursors.get(file)
 cursors.delete(file)
 if(cursor?.file!==file||cursor.birth!==st.birthtimeMs||cursor.ino!==st.ino||
    cursor.size>st.size||cursor.size===st.size&&cursor.mtime!==st.mtimeMs||
    create&&(!cursor.stats||cursor.limit!==limit)){
   cursor={file,birth:st.birthtimeMs,ino:st.ino,offset:0,create,limit,stats:create?.(limit)}
 }
 if(st.size!==cursor.size){
   const prior=cursor.legacy?.payload,tail=[]
   let changed=cursor.size==null
   const flush=()=>{
     for(const row of tail)cursor.stats.add(row)
     tail.length=0
   }
   for(const row of project(file,cursor,st.size)){
     if(row.payload.type==='thread_settings_applied')cursor.settings=row
     if(!cursor.stats)continue
     changed=true
     // The first detailed event can supersede the last legacy counter. If it
     // was already counted in a previous read, replay this file once. The
     // cursor was removed above, so a fresh pass cannot enter this path.
     if(prior?.mirrored)return refresh(file,cursor.limit,cursor.create)
     if(tail.length&&(cursor.modern||row.payload.legacy))flush()
     if(tail.length||row.payload.legacy)tail.push(row)
     else cursor.stats.add(row)
   }
   flush()
   if(changed)cursor.value=cursor.stats?.snapshot()
   cursor.size=st.size;cursor.mtime=st.mtimeMs
 }
 cursors.set(file,cursor)
 if(cursors.size>3)cursors.delete(cursors.keys().next().value)
 return cursor
}
export function sessionStats(file,limit,create){
 return refresh(file,limit,create).value
}
export function sessionLines(file,{settingsOnly=false}={}){
 if(settingsOnly){
   const row=refresh(file).settings
   return row?[row]:[]
 }
 // Explicit diagnostic snapshots must not become a second persistent cache.
 return [...project(file,{offset:0},fs.statSync(file).size)]
}
function* project(file,cursor,size){
 for(const line of completeLines(file,cursor,size)){
 if(!line.length)continue
 const head=line.subarray(0,250).toString()
 if(!line.large&&!/token_usage_record|turn_context|compacted|event_msg|response_item/.test(head))continue
 // Compaction records can contain retained images. Count the event from its header only.
 if(head.split('"payload"',1)[0].match(/"type"\s*:\s*"compacted"/)){
 yield {type:'compacted',payload:{}}
 continue
 }
 let x;try{x=JSON.parse(line.toString())}catch{continue}
 if(!x||typeof x!=='object')continue
 const p=x.payload||{}
 const t=Date.parse(x.timestamp)
 if(x.type==='turn_context'){
 yield {type:x.type,timestamp:x.timestamp,payload:{model:p.model,service_tier:p.service_tier}}
 continue
 }
 if(x.type==='event_msg'&&p.type==='thread_settings_applied'&&p.thread_settings){
 const {model,model_provider_id,service_tier,reasoning_effort}=p.thread_settings
 yield {type:x.type,payload:{type:p.type,model,model_provider_id,service_tier,reasoning_effort}}
 continue
 }
 if(x.type==='token_usage_record'){
 const {model,response_id,thread_token_usage,service_tier}=p
 const usage=usageOf(p.usage)
 if(!usage||!Number.isFinite(t))continue
 const payload={model,response_id,usage,service_tier,turn:turnId(cursor,p.turn_id)}
 if(!cursor.modern&&matchesLegacy(cursor.legacy,t,usage,thread_token_usage?.total_tokens,cursor.activeTurn)){
   cursor.legacy.payload.mirrored=true
   payload.usageAt=cursor.legacy.t
 }
 cursor.modern=true
 cursor.legacy=undefined
 cursor.legacySeen=undefined
 yield {type:x.type,timestamp:x.timestamp,payload};continue
 }
 // Only the client knows when the visible text started. Never tokenize or cache
 // item.content here. response_item.message is a duplicate without this timing.
 if(x.type==='event_msg'&&p.type==='item_completed'&&p.item?.type==='AgentMessage'){
 yield {type:x.type,timestamp:x.timestamp,payload:{type:p.type,turn:turnId(cursor,p.turn_id),...replyItem(p)}}
 continue
 }
 const {issue,turn:outcome,tool,id:outcomeId}=x.type==='event_msg'&&Number.isFinite(t)?eventOutcome(cursor,p,t):{}
 if(issue||outcome||tool||x.type==='compacted'||typeof p.type==='string'&&p.type.includes('call')||['task_started','token_count','context_compacted'].includes(p.type)){
 const payload={type:p.type,issue,outcome,tool,outcomeId,call_id:p.call_id,
   turn:turnId(cursor,p.turn_id),
   duration:count(p.duration_ms),quota:quota(p.rate_limits,t),
   latest:usageOf(p.info?.last_token_usage),cumulative:p.info?.total_token_usage,service_tier:p.service_tier??p.info?.service_tier,
   model_context_window:p.model_context_window||p.info?.model_context_window,time_to_first_token_ms:p.time_to_first_token_ms}
 const latest=payload.latest,cumulative=count(payload.cumulative?.total_tokens)
 if(!cursor.modern&&p.type==='token_count'&&latest&&cumulative&&cumulative!==cursor.legacy?.cumulative&&Number.isFinite(t)){
   const key=legacyKey(cumulative,latest)
   cursor.legacySeen??=new Set()
   if(!cursor.legacySeen.has(key)){
     cursor.legacySeen.add(key)
     cursor.legacy={payload,t,turn:cursor.activeTurn,cumulative,input:latest.input_tokens,output:latest.output_tokens,total:latest.total_tokens}
     payload.legacy=true
   }
 }
 yield {type:x.type,timestamp:x.timestamp,payload}
 }
 }
}
// A failed command can emit megabytes of output before its status and
// exit code. Project large JSON records as a stream, discarding contents
// and unknown subtrees. Never infer status by searching the output text.
const fields=new Set(('timestamp type turn_id call_id event_id response_id model model_provider_id service_tier '+
  'reasoning_effort reasoning_tokens originator cwd source other status reason will_retry willRetry exit_code phase id '+
  'started_at_ms completed_at_ms duration_ms content_token_count model_context_window time_to_first_token_ms '+
  'error message codex_error_info code status_code input_tokens output_tokens total_tokens reasoning_output_tokens '+
  'cached_input_tokens cached_tokens cache_write_input_tokens cache_write_tokens ttl_30m_tokens ttl_12h_tokens '+
  'plan_type window_minutes used_percent resets_at').split(' '))
const branches=new Set(('payload item error source subagent thread_spawn thread_settings info usage thread_token_usage '+
  'last_token_usage total_token_usage input_tokens_details output_tokens_details cache_write_tokens_details '+
  'rate_limits primary secondary').split(' '))
class Metadata {
  stack=[]
  value(token,string=false){
    const f=this.stack.at(-1)
    if(!f){
      if(token!=='{'||this.root)throw Error()
      this.root=Object.create(null)
      this.stack.push({object:true,out:this.root,step:'start'})
      return
    }
    if(token==='}'||token===']'){
      if(f.object!==(token==='}')||!['start','after'].includes(f.step))throw Error()
      this.stack.pop()
      return
    }
    if(f.step==='after'){
      if(token!==',')throw Error()
      f.step='next'
      return
    }
    if(f.step==='colon'){
      if(token!==':')throw Error()
      f.step='value'
      return
    }
    if(f.object&&f.step!=='value'){
      if(!string)throw Error()
      f.key=f.out&&token.length<128?JSON.parse(token):null
      f.step='colon'
      return
    }
    f.step='after'
    const key=f.key
    if(token==='{'||token==='['){
      if(this.stack.length>64)throw Error()
      const object=token==='{'
      let out
      if(object&&f.out&&branches.has(key))out=f.out[key]=Object.create(null)
      this.stack.push({object,out,step:'start'})
    }else{
      if(!string&&!/^(?:null|true|false|-?\d+(?:\.\d+)?(?:[Ee][+-]?\d+)?)$/.test(token))throw Error()
      if(f.out&&fields.has(key))f.out[key]=JSON.parse(Buffer.from(token,'latin1').toString())
    }
  }
  feed(bytes){
    if(this.bad)return
    // latin1 preserves byte boundaries even when a chunk splits a UTF-8 codepoint.
    const text=bytes.toString('latin1')
    const symbols=/["\\\x00-\x1f]/g
    try{
      for(let i=0;i<text.length;){
        if(this.string!=null){
          const start=i
          if(this.escape){this.escape=false;i++}
          symbols.lastIndex=i
          for(;;){
            const m=symbols.exec(text)
            if(!m){i=text.length;break}
            i=symbols.lastIndex
            if(m[0]==='"')break
            if(m[0]!=='\\')throw Error()
            if(i===text.length){this.escape=true;break}
            symbols.lastIndex=++i
          }
          if(this.string.length<4096)this.string+=text.slice(start,Math.min(i,start+4096))
          if(!this.escape&&text[i-1]==='"'&&symbols.lastIndex){
            this.value(this.string.length>=4096?'"..."':this.string,true)
            this.string=null
          }
        }else{
          const ch=text[i++]
          if(/\s|[{}[\]:,"]/.test(ch)){
            if(this.literal){this.value(this.literal);this.literal=''}
            if(ch==='"')this.string='"'
            else if(!/\s/.test(ch))this.value(ch)
          }else{
            this.literal=(this.literal||'')+ch
            if(this.literal.length>128)throw Error()
          }
        }
      }
    }catch{this.bad=true}
  }
  finish(){
    const ok=!this.bad&&!this.stack.length&&!this.literal&&this.string==null&&this.root?.type
    const line=Buffer.from(ok?JSON.stringify(this.root):'')
    line.large=true
    return line
  }
}
// Shared by plain files and the Zstandard decoder. Raw chunks may be reused
// by the next fs.readSync, so only the unfinished suffix needs copying.
const limit=131072
export function* splitLines(state,chunk,final=false){
  state.offset??=0
  state.length??=0
  for(let i=0;i<chunk.length||final&&state.length;){
    const end=chunk.indexOf(10,i),part=chunk.subarray(i,end<0?chunk.length:end)
    i=end<0?chunk.length:end+1
    state.length+=part.length
    if(!state.parser&&state.length>limit){
      state.parser=new Metadata()
      for(const b of state.parts||[])state.parser.feed(b)
      state.parts=null
    }
    if(state.parser)state.parser.feed(part)
    if(end<0&&!final){
      if(!state.parser)(state.parts??=[]).push(Buffer.from(part))
      break
    }
    const line=state.parser?state.parser.finish():state.parts?Buffer.concat([...state.parts,part],state.length):part
    state.offset+=state.length+(end<0?0:1)
    state.parser=state.parts=null
    state.length=0
    if(line.length||line.large)yield line
  }
}
function readBlock(fd,block,pos,size,metrics){
 const n=fs.readSync(fd,block,0,Math.min(block.length,size-pos),pos)
 if(metrics)metrics.readBytes=(metrics.readBytes||0)+n
 return n
}
// Large tool outputs may arrive in many writes. Check only the appended
// bytes for a terminator before replaying an unfinished record. Keep its
// start offset, never its raw contents or a partially decoded JSON object.
function hasNewline(fd,pos,size,metrics){
 const probe=Buffer.alloc(Math.min(65536,size-pos))
 while(pos<size){
   const n=readBlock(fd,probe,pos,size,metrics)
   if(!n)return false
   if(probe.subarray(0,n).includes(10))return true
   pos+=n
 }
 return false
}
export function* completeLines(file,cursor,size,metrics){
 if(size<=cursor.offset)return
 const fd=fs.openSync(file,'r')
 let pos=cursor.offset
 try{
 if(cursor.size>pos+limit&&size>cursor.size&&!hasNewline(fd,cursor.size,size,metrics))return
 const block=Buffer.alloc(Math.min(1024*1024,size-pos)),state={offset:pos}
 while(pos<size){
 const n=readBlock(fd,block,pos,size,metrics)
 if(!n)break
 for(const line of splitLines(state,block.subarray(0,n))){
 cursor.offset=state.offset
 yield line
 }
 cursor.offset=state.offset
 pos+=n
 }
 }finally{fs.closeSync(fd)}
}
