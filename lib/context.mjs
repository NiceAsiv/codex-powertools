import fs from 'node:fs'
import {countTokens,setMergeCacheSize} from './tokenizer.mjs'
setMergeCacheSize(0)
const colors={'消息':'#456be5','系统提示':'#f2936f','系统工具':'#38a297','技能':'#928980','规则':'#96a1b1','子智能体':'#7167df','插件':'#9655eb','MCP 工具':'#a0a0ab','记忆文件':'#bc8947','其他开销':'#a1a6b3','剩余空间':'var(--secondary)'}
const tags={skills_instructions:['技能','技能说明'],skill:['技能','已载入技能'],permissions:['规则','权限'],environment_context:['系统提示','运行环境'],tools:['系统工具','工具说明'],plugins:['插件','插件说明'],plugin:['插件','插件说明'],multi_agent_role:['子智能体','角色'],multi_agent_mode:['子智能体','协作模式'],subagent_notification:['子智能体','通知'],app_context:['系统提示','应用环境'],command_sessions:['系统提示','命令会话'],memory:['记忆文件','记忆'],user_instructions:['规则','用户指令']}
const label=s=>typeof s==='string'&&/^[a-zA-Z0-9_.:/-]{1,120}$/.test(s)?s:'其他'
// Largest-remainder calibration from agy-powertools/lib/context.mjs (MIT, see LICENSE-agy).
function apportionCounts(weights, targetTotal) {
  const totalWeight = weights.reduce((sum, w) => sum + Math.max(0, w), 0);
  if (!(totalWeight > 0) || !(targetTotal > 0)) return weights.map(() => 0);
  const exact = weights.map(w => targetTotal * Math.max(0, w) / totalWeight);
  const counts = exact.map(Math.floor);
  const order = exact
    .map((value, index) => ({ index, remainder: value - counts[index] }))
    .sort((a, b) => b.remainder - a.remainder);
  const remaining = targetTotal - counts.reduce((sum, count) => sum + count, 0);
  for (let i = 0; i < remaining; i++) counts[order[i % order.length].index]++;
  return counts;
}

function counter(compacted=false){
 const groups=new Map(),calls=new Map()
 let base=0,visible=0,generated=0,previous=null,priorVisible=0
 let userImages=0,toolImages=0,complete=true
 const residual=new Map()
 function track(key,value){residual.set(key,(residual.get(key)||0)+value)}
 function reconcile(usage,raw,gap){
 const {input_tokens:input,output_tokens:output,total_tokens:total,reasoning_output_tokens:reasoning=0}=usage
 if(![input,output,total,reasoning].every(Number.isSafeInteger)||input+output!==total||reasoning>output)complete=false
 if(complete){
 // Net changes, not per-image prices. Retractions stay signed across requests.
 const addedInput=raw-priorVisible-generated
 const delta=input-(previous??0)-addedInput
 const label=previous==null?(compacted?'压缩后首轮输入差额':'首轮输入差额'):
 userImages&&toolImages?'混合图像输入差额':userImages?'用户含图输入差额':toolImages?'工具含图输入差额':'其余输入差额'
 track(label,delta)
 track('推理输出记录',reasoning)
 track('其余输出差额',output-generated-reasoning)
 }
 previous=total;priorVisible=raw;generated=0;userImages=0;toolImages=0
 if(!gap)return []
 if(!complete)return [{name:'其他开销',label:'缺少分项记录',tokens:gap}]
 const buckets=[...residual].filter(([,n])=>n>0)
 const amounts=apportionCounts(buckets.map(([,n])=>n),gap)
 return buckets.map(([label],i)=>({name:'其他开销',label,tokens:amounts[i]}))
 }
 function add(category,key,text){
 if(!text)return
 if(typeof text!=='string')text=JSON.stringify(text)
 const n=countTokens(text,{disallowedSpecial:new Set()})
 if(!n)return
 visible+=n
 const group=groups.get(category)||new Map()
 group.set(key,(group.get(key)||0)+n)
 groups.set(category,group)
 }
 function message(role,text){
 const fallback=role==='developer'||role==='system'?['系统提示',role==='developer'?'开发者指令':'系统指令']:['消息',role==='user'?'用户消息':'助手消息']
 if(/^# AGENTS\.md instructions/i.test(text)){add('规则','AGENTS.md',text);return}
 if(role==='assistant'){add(...fallback,text);return}
 const blocks=/<(skills_instructions|skill|permissions|environment_context|tools|plugins?|multi_agent_role|multi_agent_mode|subagent_notification|app-context|command_sessions|memory|user_instructions)(?:\s[^>]*)?>[\s\S]*?<\/\1>/gi
 let offset=0
 for(const m of text.matchAll(blocks)){
 add(...fallback,text.slice(offset,m.index))
 const key=m[1].toLowerCase().replaceAll('-','_')
 if(key==='skills_instructions'){
 for(const line of m[0].split('\n')){
 const name=line.match(/^- ([\w.:-]+): /)?.[1]
 add(name?.includes(':')?'插件':'技能',name?label(name):'技能说明',line)
 }
 }else if(key==='tools'){
 for(const line of m[0].split('\n')){
 const name=line.match(/^- (mcp__[\w-]+): /)?.[1]
 if(name)add('MCP 工具',label(name),line)
 else add('系统工具','工具说明',line)
 }
 }else add(...tags[key],m[0])
 offset=m.index+m[0].length
 }
 add(...fallback,text.slice(offset))
 }
 function item(p){
 if(!p)return
 const before=visible
 if(p.type==='message'&&p.role==='user'&&Array.isArray(p.content))userImages+=p.content.filter(c=>c.type==='input_image').length
 if(Array.isArray(p.output))toolImages+=p.output.filter(c=>c.type==='input_image').length
 if(p.type==='additional_tools'){
 for(const group of p.tools||[]){
 const ns=label(group.name)
 const category=/^mcp(__|_)/.test(ns)?'MCP 工具':ns==='collaboration'?'子智能体':'系统工具'
 if(Array.isArray(group.tools)){
 add(category,ns+' · 说明',group.description)
 for(const tool of group.tools)add(category,ns+'.'+label(tool.name),tool)
 }else add(category,ns,group)
 }
 }else if(p.type==='message'){
 for(const c of p.content||[])if(typeof c?.text==='string'&&['input_text','output_text','text'].includes(c.type))message(p.role,c.text)
 }else if(p.type?.endsWith('_call')){
 const name=label(p.name||p.type)
 if(p.call_id)calls.set(p.call_id,name)
 add('消息','调用 · '+name,p.arguments||p.input||p.action)
 }else if(p.type?.endsWith('_call_output')){
 const value=typeof p.output==='string'?p.output:Array.isArray(p.output)?p.output.map(c=>c.text||'').join('\n'):''
 add('消息','返回 · '+(calls.get(p.call_id)||'工具'),value)
 }else if(p.type==='reasoning')for(const c of p.summary||[])add('消息','推理摘要',c.text)
 if(p.type?.endsWith('_call')||p.role==='assistant'||p.type==='reasoning')generated+=visible-before
 }
 function snapshot(usage){
 const total=usage.total_tokens
 const entries=[...groups].flatMap(([name,group])=>[...group].map(([label,n])=>({name,label,n})))
 if(base)entries.push({name:'系统提示',label:'基础指令',n:base})
 const raw=entries.reduce((sum,e)=>sum+e.n,0)
 if(!Number.isSafeInteger(total)||total<0)return
 const amounts=apportionCounts(entries.map(e=>e.n),Math.min(total,raw))
 entries.forEach((e,i)=>{e.tokens=amounts[i]})
 const gap=Math.max(total-raw,0)
 entries.push(...reconcile(usage,raw,gap))
 const categories=[]
 for(const [name,color] of Object.entries(colors)){
 const children=entries.filter(e=>e.name===name&&e.tokens>0).map(({label,tokens})=>({label,tokens})).sort((a,b)=>b.tokens-a.tokens)
 if(children.length)categories.push({label:name,color,tokens:children.reduce((n,c)=>n+c.tokens,0),children})
 }
 return {categories,total,scaled:raw>total,adjusted:gap>0&&[...residual.values()].some(n=>n<0),complete}
 }
 return {item,snapshot,setBase(text){if(text)base=countTokens(text,{disallowedSpecial:new Set()})}}
}

// Replay the latest compacted history, then only process newly appended complete lines.
export function createBreakdown(){
 let active,birth,offset=0,counts,result,base
 return function update(file){
 const stat=fs.statSync(file)
 const fd=fs.openSync(file,'r')
 try{
 const buf=Buffer.alloc(512*1024)
 if(active!==file||birth!==stat.birthtimeMs||stat.size<offset){
 active=file;birth=stat.birthtimeMs;offset=0;counts=counter();result=null;base=null
 // Only parse the session header and suffix after the most recent compaction.
 const header=Buffer.alloc(Math.min(stat.size,4*1024*1024))
 fs.readSync(fd,header,0,header.length,0)
 try{const meta=JSON.parse(header.subarray(0,header.indexOf(10)).toString());base=meta.payload?.base_instructions?.text;counts.setBase(base)}catch{}
 for(let end=stat.size;end>0;){
 const start=Math.max(0,end-buf.length),size=end-start
 fs.readSync(fd,buf,0,size,start)
 const idx=buf.subarray(0,size).lastIndexOf('"type":"compacted"')
 if(idx>=0){
 const nl=buf.lastIndexOf(10,idx)
 if(nl>=0){offset=start+nl+1;break}
 }
 if(!start)break
 end=start+256
 }
 }
 let pos=offset,tail=Buffer.alloc(0)
 while(pos<stat.size){
 const n=fs.readSync(fd,buf,0,Math.min(buf.length,stat.size-pos),pos)
 if(!n)break
 let i=0
 while(i<n){
 const end=buf.subarray(0,n).indexOf(10,i)
 if(end<0){tail=Buffer.concat([tail,buf.subarray(i,n)]);break}
 const line=tail.length?Buffer.concat([tail,buf.subarray(i,end)]):buf.subarray(i,end)
 tail=Buffer.alloc(0);i=end+1;offset=pos+i
 if(!/response_item|compacted|token_usage_record/.test(line.subarray(0,150).toString()))continue
 let x;try{x=JSON.parse(line.toString())}catch{continue}
 const p=x.payload||{}
 if(x.type==='compacted'){
 counts=counter(true);counts.setBase(base);result=null
 for(const r of p.replacement_history||[])counts.item(r)
 }else if(x.type==='response_item')counts.item(p)
 else if(x.type==='token_usage_record'&&p.usage)result=counts.snapshot(p.usage)
 }
 pos+=n
 }
 return result
 }finally{fs.closeSync(fd)}
 }
}
