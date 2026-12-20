import {sessionLines} from './lib/session-lines.mjs'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
const root=path.join(process.env.CODEX_HOME||path.join(os.homedir(),'.codex'),'sessions')
const files=new Map()
export function locate(id){
 if(!/^[a-f0-9-]{36}$/i.test(id))return
 if(files.has(id))return files.get(id)
 const date=new Date(parseInt(id.replaceAll('-','').slice(0,12),16))
 for(let offset of [0,-1,1]){
 const day=path.join(root,new Date(+date+offset*86400000).toISOString().slice(0,10).replaceAll('-','/'))
 if(!fs.existsSync(day))continue
 const file=fs.readdirSync(day).find(n=>n.endsWith(id+'.jsonl'))
 if(file){files.set(id,path.join(day,file));return files.get(id)}
 }
}
export function stats(file){
 let calls=0,errors=0,retries=0,requests=0;const models=new Map()
 let start,prev,window,model,total,last,ttft,turns=0,compact=0,tools=0,elapsed=0,out=0,series=[],seen=new Set()
 for(const x of sessionLines(file)){
 const p=x.payload||{},t=Date.parse(x.timestamp)
 if(x.type==='response_item'&&['function_call','custom_tool_call','web_search_call','local_shell_call','image_generation_call'].includes(p.type))calls++
 if(x.type==='event_msg'&&p.type==='error')errors++
 if(x.type==='event_msg'&&['retry','automatic_retry'].includes(p.type))retries++
 if(x.type==='compacted')compact++
 if(p.type==='task_started'){turns++;start=t;prev=null;window=p.model_context_window||window}
 if(p.type==='task_complete')ttft=p.time_to_first_token_ms??ttft
 if(x.type==='response_item'&&p.type?.endsWith('call_output')&&prev){tools+=t-(start||prev);start=t}
 if(p.model_context_window)window=p.model_context_window
 if(x.type!=='token_usage_record'||!p.usage||(p.response_id&&seen.has(p.response_id)))continue
 if(p.response_id)seen.add(p.response_id)
 model=p.model;total=p.thread_token_usage;last=p.usage
 requests++
 models.set(model,(models.get(model)||0)+last.total_tokens)
 let ms=t-start
 if(ms>0){elapsed+=ms;out+=last.output_tokens
 series.push({speed:last.output_tokens*1000/ms,cache:last.cached_input_tokens/Math.max(1,last.input_tokens)*100,ms,tokens:last.output_tokens})}
 prev=start=t
 }
 if(!last||!window||!series.length)return
 return {model,window,total,last,turns,compact,tools,elapsed,ttft,steps:requests,calls,errors,retries,models:[...models].sort((a,b)=>b[1]-a[1]),avg:out*1000/elapsed,peak:series.reduce((m,x)=>Math.max(m,x.speed),0),series:series.slice(-14)}
}

