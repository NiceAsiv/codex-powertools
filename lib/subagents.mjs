import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {createRequire} from 'node:module'
import {sessionLines} from './session-lines.mjs'
import {rateFor,codexCost} from './cost.mjs'
import {cached} from './catalog.mjs'

function index(home){
 const rows=new Map()
 const dbFile=fs.readdirSync(home).filter(n=>/^state_\d+\.sqlite$/.test(n)).sort((a,b)=>parseInt(b.slice(6))-parseInt(a.slice(6)))[0]
 if(dbFile){
 let db
 try{
 const {DatabaseSync}=createRequire(import.meta.url)('node:sqlite')
 db=new DatabaseSync(path.join(home,dbFile),{readOnly:true})
 for(const r of db.prepare(`SELECT id, agent_nickname AS name, agent_role AS role, model,tokens_used AS total,
 json_extract(source,'$.subagent.thread_spawn.parent_thread_id') AS parent
 FROM threads WHERE json_valid(source) AND source LIKE '%thread_spawn%'`).all())if(r.parent)rows.set(r.id,r)
 try{
 for(const edge of db.prepare('SELECT parent_thread_id AS parent,child_thread_id AS id,status FROM thread_spawn_edges').all())
 rows.set(edge.id,{...rows.get(edge.id),...edge})
 }catch{}
 }catch{}finally{db?.close()}
 }
 return rows
}
function summarize(file,r,prices){
 let window,last,start,active=false,model=r.model,steps=0,input=0,cache=0,output=0,total=0,elapsed=0,generated=0,cost=0,priced=true,compact=0
 const seen=new Set()
 for(const x of sessionLines(file)){
 const p=x.payload,t=Date.parse(x.timestamp)
 if(x.type==='compacted')compact++
 if(p.type==='task_started'){active=true;start=t}
 if(['task_complete','turn_aborted'].includes(p.type))active=false
 if(p.type?.endsWith('call_output'))start=t
 window=p.model_context_window||window
 if(x.type!=='token_usage_record'||!p.usage||p.thread_id&&p.thread_id!==r.id||p.response_id&&seen.has(p.response_id))continue
 if(p.response_id)seen.add(p.response_id)
 const u=p.usage
 model=p.model||model
 steps++;input+=u.input_tokens;cache+=u.cached_input_tokens||0;output+=u.output_tokens;total+=u.total_tokens
 last=u.total_tokens
 if(start&&t>start){elapsed+=t-start;generated+=u.output_tokens}
 start=t
 const charge=codexCost({model,inputTokens:u.input_tokens-(u.cached_input_tokens||0),cacheReadTokens:u.cached_input_tokens||0,outputTokens:u.output_tokens,cacheWriteTokens:u.cache_write_input_tokens||0},[rateFor(model,prices)])
 if(charge==null)priced=false
 else cost+=charge
 }
 if(!steps)return null
 return {model,active,steps,total,input,output,cache,window,last,compact,cost:priced?cost:null,speed:elapsed?generated*1000/elapsed:null}
}
export function createSubagents(home=process.env.CODEX_HOME||path.join(os.homedir(),'.codex')){
 const root=path.join(home,'sessions'),headers=new Map(),summaries=new Map()
 let refreshAt=0,tree=new Map(),prices={}
 function refresh(){
 const rows=index(home)
 for(const name of fs.readdirSync(root,{recursive:true})){
 if(!name.endsWith('.jsonl'))continue
 const file=path.join(root,name)
 let id=name.slice(-42,-6)
 if(!rows.has(id)&&!headers.has(name)){
 try{
 const fd=fs.openSync(file,'r'),buf=Buffer.alloc(131072)
 try{
 const n=fs.readSync(fd,buf)
 const line=buf.toString('utf8',0,n).split('\n')[0]
 const p=JSON.parse(line).payload,spawn=p.source?.subagent?.thread_spawn
 const parent=spawn?.parent_thread_id||(p.source?.subagent&&p.parent_thread_id)
 headers.set(name,parent?{parent,id:p.id,name:p.agent_nickname||spawn?.agent_nickname,role:p.agent_role||spawn?.agent_role}:null)
 }finally{fs.closeSync(fd)}
 }catch{headers.set(name,null)}
 }
 const h=headers.get(name)
 if(h)id=h.id
 if(rows.has(id)||h)rows.set(id,{...h,...rows.get(id),file})
 }
 tree=new Map()
 for(const r of rows.values()){
 if(!tree.has(r.parent))tree.set(r.parent,[])
 tree.get(r.parent).push(r)
 }
 prices=cached()
 }
 return (parent,now=Date.now())=>{
 if(now>=refreshAt){
 refreshAt=now+5000
 try{refresh()}catch{return []}
 }
 const seen=new Set([parent]),agents=[],pending=[parent]
 for(const next of pending)for(const r of tree.get(next)||[]){
 if(seen.has(r.id))continue
 seen.add(r.id);pending.push(r.id)
 let s
 if(r.file)try{
 const stat=fs.statSync(r.file),key=[stat.size,stat.mtimeMs,stat.birthtimeMs].join(':')
 let cached=summaries.get(r.id)
 if(cached?.key!==key){
 cached={key,data:summarize(r.file,r,prices)}
 summaries.set(r.id,cached)
 }
 s=cached.data
 }catch{}
 agents.push({id:r.id,name:r.name||r.role||'子智能体 '+(agents.length+1),role:r.role,closed:r.status==='closed',...s||{model:r.model,total:r.total,indexOnly:true}})
 }
 return agents
 }
}
