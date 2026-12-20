import {catalog,cached,refresh} from './catalog.mjs'
import {estimateQuota} from './estimate.mjs'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {parentPort} from 'node:worker_threads'
import {summarizeRequests} from './dashboard.mjs'
const root=path.join(process.env.CODEX_HOME||path.join(os.homedir(),'.codex'),'sessions'),cache=new Map()
function read(file,stat){
 let c=cache.get(file)
 if(!c||c.offset>stat.size||c.birth!==stat.birthtimeMs){c={offset:0,birth:stat.birthtimeMs,rows:[],errors:[],history:[],project:'未分组'};cache.set(file,c)}
 if(c.offset===stat.size)return c
 const fd=fs.openSync(file,'r'),buf=Buffer.alloc(1024*1024)
 let pos=c.offset,tail=Buffer.alloc(0),skip=false
 try{while(pos<stat.size){
 const n=fs.readSync(fd,buf,0,Math.min(stat.size-pos,buf.length),pos);if(!n)break
 let i=0
 while(i<n){
 let end=buf.subarray(0,n).indexOf(10,i)
 if(end<0){if(!skip){tail=Buffer.concat([tail,buf.subarray(i,n)]);if(tail.length>2097152)skip=true}break}
 const l=skip||end-i+tail.length>131072?'':(tail.length?Buffer.concat([tail,buf.subarray(i,end)]):buf.subarray(i,end)).toString('utf8')
 skip=false;tail=Buffer.alloc(0);i=end+1;c.offset=pos+i
 if(!/session_meta|turn_context|token_usage_record|event_msg|response_item/.test(l.slice(0,115)))continue
 let x;try{x=JSON.parse(l)}catch{continue}
 const p=x.payload||{},t=Date.parse(x.timestamp)
 if((x.type==='session_meta'||x.type==='turn_context')&&p.cwd)c.project=path.basename(p.cwd)||'未分组'
 if(x.type==='event_msg'&&p.rate_limits?.primary&&(!p.rate_limits.limit_id||p.rate_limits.limit_id==='codex'))c.quota={t,plan:p.rate_limits.plan_type,windows:[p.rate_limits.primary,p.rate_limits.secondary].filter(Boolean).map(w=>[w.used_percent,w.window_minutes,w.resets_at])}
 if(x.type==='session_meta'){c.thread=p.id;c.tier=undefined}
 if(x.type==='event_msg'&&p.type==='thread_settings_applied'&&(!p.thread_id||!c.thread||p.thread_id===c.thread))c.tier=p.thread_settings?.service_tier
 if(x.type==='token_usage_record')c.model=p.model
 if(c.quota?.t===t&&p.rate_limits?.primary)for(const [v,min,reset] of c.quota.windows)c.history.push([t,min,v,reset,c.quota.plan])
 if(x.type==='event_msg'&&p.type==='error')c.errors.push([t,c.project,String(p.codex_error_info?.type||'会话错误'),c.thread,c.model])
 if(p.type==='task_started'||p.type?.endsWith('call_output'))c.start=t
 if(x.type!=='token_usage_record'||!p.usage)continue
 const u=p.usage
 c.rows.push([t,p.model||'未知',c.project,u.input_tokens-u.cached_input_tokens,u.cached_input_tokens,u.output_tokens,u.reasoning_output_tokens||0,t>c.start?t-c.start:0,p.response_id,p.thread_id||c.thread,u.cache_write_input_tokens||0,(p.service_tier??c.tier)==='priority'])
 c.start=t
 }
 pos+=n
 }}finally{fs.closeSync(fd)}
 return c
}
parentPort.on('message',async({days,refreshPrices})=>{
 try{
 const missing=refreshPrices?await refresh():[];const prices=cached();const now=new Date(),from=+new Date(now.getFullYear(),now.getMonth(),now.getDate()-days+1)
 const seen=new Set(),rows=[],errors=[],cycle=[],history=[],since=Math.min(from,Date.now()-7*86400000)
 let quota,miss=0
 for(const name of fs.readdirSync(root,{recursive:true}).filter(x=>x.endsWith('.jsonl')).sort().reverse()){
 try{
 const file=path.join(root,name),stat=fs.statSync(file)
 if(stat.mtimeMs<since)continue
 const c=read(file,stat)
 for(const point of c.history)if(point[0]>=since)history.push(point)
 for(const r of c.rows){if(r[0]<since||r[8]&&seen.has(r[8]))continue;if(r[8])seen.add(r[8]);cycle.push(r);if(r[0]>=from)rows.push([...r.slice(0,8),r[9],rows.length+1,r[10],r[11]])}
 errors.push(...c.errors.filter(e=>e[0]>=from))
 if(c.quota&&(!quota||quota.t<c.quota.t))quota={...c.quota,history:c.history.slice(-500)}
 }catch{miss++}
 }
 if(quota)quota.estimates=estimateQuota(quota,cycle,history,prices)
 rows.sort((a,b)=>b[0]-a[0])
 const summary=summarizeRequests(rows.map(([timestampMs,model,projectName,inputTokens,cacheReadTokens,outputTokens])=>({timestampMs,model,projectName,inputTokens,cacheReadTokens,outputTokens,status:'recorded'})),{start:from,end:Date.now()+1})
 parentPort.postMessage({catalog:catalog(),prices,missing,rows,errors,quota,miss,days,from,tokens:summary.tokens})
 }catch(e){console.error(e.message);parentPort.postMessage({error:'日志读取失败',days})}
})
