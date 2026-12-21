// Adapted from citizenll/codex-powertools 0.6.1. See ../licenses.
import fs from 'node:fs'
// Cache only usage records and timing fields. Never retain conversation bodies.
const count=n=>Number.isSafeInteger(n)&&n>=0?n:null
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
export function sessionLines(file){
 const st=fs.statSync(file)
 let cursor=cursors.get(file)
 cursors.delete(file)
 if(cursor?.file!==file||cursor.birth!==st.birthtimeMs||cursor.offset>st.size)
 cursor={file,birth:st.birthtimeMs,offset:0,rows:[]}
 cursors.set(file,cursor)
 if(cursors.size>3)cursors.delete(cursors.keys().next().value)
 if(st.size===cursor.offset)return cursor.rows
 for(const line of completeLines(file,cursor,st.size)){
 if(!line)continue
 const head=line.subarray(0,250).toString()
 if(!/token_usage_record|turn_context|compacted|event_msg|response_item/.test(head))continue
 // Compaction records can contain retained images. Count the event from its header only.
 if(head.split('"payload"',1)[0].match(/"type"\s*:\s*"compacted"/)){
 cursor.rows.push({type:'compacted',payload:{}})
 continue
 }
 if(line.length>131072){
 const timestamp=head.match(/"timestamp":"([^"]+)"/)?.[1],type=head.match(/"payload":\{"type":"([^"]+)"/)?.[1]
 if(timestamp&&type&&type.includes('call'))cursor.rows.push({timestamp,type:'response_item',payload:{type,call_id:head.match(/"call_id":"([^"]+)"/)?.[1]}})
 continue
 }
 let x;try{x=JSON.parse(line.toString())}catch{continue}
 const p=x.payload||{}
 if(x.type==='turn_context'){
 cursor.rows.push({type:x.type,timestamp:x.timestamp,payload:{model:p.model,service_tier:p.service_tier}})
 continue
 }
 if(x.type==='event_msg'&&p.type==='thread_settings_applied'&&p.thread_settings){
 const {model,model_provider_id,service_tier,reasoning_effort}=p.thread_settings
 cursor.rows.push({type:x.type,payload:{type:p.type,model,model_provider_id,service_tier,reasoning_effort}})
 continue
 }
 if(x.type==='token_usage_record'){
 const {model,response_id,usage,thread_token_usage,service_tier}=p
 cursor.rows.push({type:x.type,timestamp:x.timestamp,payload:{model,response_id,usage,thread_token_usage,service_tier}});continue
 }
 if(x.type==='compacted'||p.type?.includes('call')||['task_started','task_complete','turn_aborted','error','retry','automatic_retry','token_count'].includes(p.type))
 cursor.rows.push({type:x.type,timestamp:x.timestamp,payload:{type:p.type,call_id:p.call_id,
   turn:typeof p.turn_id==='string'&&/^[\da-f-]{36}$/i.test(p.turn_id)?p.turn_id.slice(-12):null,
   duration:count(p.duration_ms),quota:quota(p.rate_limits,Date.parse(x.timestamp)),
   latest:p.info?.last_token_usage,cumulative:p.info?.total_token_usage,service_tier:p.service_tier??p.info?.service_tier,
   model_context_window:p.model_context_window||p.info?.model_context_window,time_to_first_token_ms:p.time_to_first_token_ms}})
 }
 return cursor.rows
}
// Read complete records only. Keep just the header for oversized tool output and images.
export function* completeLines(file,cursor,size){
 const fd=fs.openSync(file,'r'),block=Buffer.alloc(1024*1024)
 let pos=cursor.offset,tail=Buffer.alloc(0),skip=false
 try{
 while(pos<size){
 const n=fs.readSync(fd,block,0,Math.min(block.length,size-pos),pos)
 if(!n)break
 const chunk=block.subarray(0,n)
 for(let i=0;i<n;){
 const e=chunk.indexOf(10,i)
 if(e===-1){if(!skip)tail=Buffer.concat([tail,chunk.subarray(i)]);if(tail.length>131072){tail=tail.subarray(0,131073);skip=true};break}
 const line=skip?tail:tail.length?Buffer.concat([tail,chunk.subarray(i,e)]):chunk.subarray(i,e)
 i=e+1;cursor.offset=pos+i;skip=false;tail=Buffer.alloc(0)
 yield line
 }
 pos+=n
 }
 }finally{fs.closeSync(fd)}
}
