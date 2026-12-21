import {version} from '../package.json'
import changes from '../CHANGELOG.md'
import face from './google-sans-flex-latin-full-normal.woff2'
if(![...document.fonts].some(f=>f.family==='Google Sans Flex')){const font=new FontFace('Google Sans Flex',face,{weight:'100 1000'});document.fonts.add(font);font.load()}
import {mountTips} from './tooltip.js'
import tipCSS from './tooltip.css'
import basePlanCSS from './plan-base.css'
import {planOf} from '../lib/plans.mjs'
import planCSS from './plans.css'
import theme from './tokens.css'
import {rateFor,codexCost} from '../lib/cost.mjs'
import symbols from './icons.json'
import {style as menuCSS,kT,lT,mT,nT} from './menu.jsx'
import {Dubias} from "./dubias.jsx"
import React from 'react'
import {createRoot} from 'react-dom/client'
import * as Dashboard from '../lib/dashboard.mjs'
import css from './agy.css'
const D={...Dashboard,subscriptionIdentity:t=>planOf(t)||Dashboard.subscriptionIdentity(t)}
const R=React,h=R.createElement,useMemo=R.useMemo,t=x=>x,text=x=>x
const Uy=({children,variant,size,tooltip,...props})=><button className={variant==="secondary"?"pt-button-secondary":undefined} {...props} title={tooltip}>{children}</button>
function dq({name,size=16,...props}){
 if(symbols[name])return <svg width={size} height={size} viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" {...props}><path d={symbols[name]}/></svg>
 return null
}
function create(env){
// ORIGINAL
// SETTINGS
return {Extra,Refresh,icon,AccountSwitcher,Quotas,Overview,EventTable,Tabs,Pricing,QuotaBurnCard,Select}
}
// ACCOUNT

globalThis.__ptReact=(node,initial,action)=>{
node.replaceChildren();const controller=new AbortController();mountTips(node,controller.signal);const root=createRoot(node),env={settingsError:()=>null,options:()=>({language:'zh-CN',overviewRange:initial.preset||'today'}),state:()=>({conversationId:document.querySelector('[data-app-action-sidebar-thread-active=true]')?.dataset.sidebarArchiveThreadId}),capabilities:()=>({}),account:()=>null,accounts:()=>[],estimates:()=>[],fxRates:()=>({}),fxRate:()=>1,change:({overviewRange:v})=>action('range',v)}
env.request=k=>k==='pricing.refresh'?action('pull'):Promise.reject(Error('不支持的操作'));env.refreshState=()=>{};env.loadDashboard=()=>{};const {Extra,Refresh,icon,Quotas,Overview,EventTable,Tabs,Pricing,QuotaBurnCard,Select}=create(env)
function App({data,page,prices,filter}){
 
 const dash=useMemo(()=>{
 const requests=data.rows.map(([timestampMs,model,projectName,inputTokens,cacheReadTokens,outputTokens,thinkingTokens,durationMs,conversationId,id,cacheWriteTokens=0,fast=false],i)=>{
 const p=rateFor(model,prices)
 return {fast,id:id||String(i),timestampMs,model,projectName,projectPath:projectName,inputTokens,cacheReadTokens,outputTokens,thinkingTokens,durationMs,conversationId,status:'recorded',cacheHitPercent:100*cacheReadTokens/(inputTokens+cacheReadTokens||1),tps:durationMs?+(outputTokens*1000/durationMs).toFixed(1):null,costUsd:codexCost({model,inputTokens,cacheReadTokens,outputTokens,cacheWriteTokens},[p])}
 })
 return {requests,pricing:{rates:[...new Set([...(data.catalog||[]).map(c=>c.model),...requests.map(r=>r.model)])].map(model=>rateFor(model,prices))},errors:data.errors.map(([timestampMs,projectName,error,conversationId,model],i)=>({timestampMs,projectName,error,conversationId,model,id:'err'+i,status:'error'}))}
 },[data,prices])
 env.options=()=>({language:"zh-CN",overviewRange:initial.preset||"today"});env.change=({overviewRange:v})=>action("range",v);configure(env,data.quota,()=>action("refresh",0));const cap=env.capabilities();env.capabilities=()=>({...cap,models:(data.catalog||[]).flatMap(m=>m.efforts.map(e=>({modelId:m.model+" ("+e+")"})))});const [,force]=R.useReducer(n=>n+1,0);env.redraw=force;
 R.useEffect(()=>{document.addEventListener('pt-preferences',force);return ()=>document.removeEventListener('pt-preferences',force)},[])
 const options=prefs()
 const tab=['overview','requests','errors','quota','pricing','settings','dubias'][page]
 return <><style>{css+tipCSS+theme+menuCSS+accountCSS+basePlanCSS+planCSS}</style><div className="pt-page" data-motion={options.motion} style={options.systemFont?{"--font-sans":"system-ui",fontFamily:"system-ui"}:{}} data-page-tab={tab} data-sticky-filter={page<3?'true':undefined}>
 <div className="pt-header-wrap" data-testid="agy-management-header"><header className="pt-header"><h1><span className="pt-heading-icon">{icon('tune',18)}</span>Powertools</h1><div className="pt-toolbar">
 <Tabs testId="agy-page-tabs" value={String(page)} onChange={v=>action('page',v)} items={['概览','请求事件','错误事件','账号与额度','价格','设置','模型检测'].map((v,i)=>[String(i),v]).sort((a,b)=>Number(a[0]==='5')-Number(b[0]==='5'))}/>
 <Refresh testId="agy-refresh-dashboard" onClick={()=>action('refresh',0)}/><button title="关闭" onClick={()=>action('close',0)}>{icon('close',18)}</button></div></header></div>
 <div className="pt-content" key={tab} onScroll={e=>e.currentTarget.closest('.pt-page').toggleAttribute('data-scrolled',e.currentTarget.scrollTop>2)}><div className="pt-body" data-wide={page===1||page===2?tab:undefined}>{page===6?<Dubias/>:page===3?<Quotas/>:page===4?<Pricing dashboard={dash}/>:page>2?<Extra {...{data,dash,page,action,prices,Pricing,QuotaBurnCard,Select}}/>:page===0?<Overview dashboard={dash} onDrillDown={f=>action('drill',f)}/>:<EventTable dashboard={dash} errors={page===2} initialFilter={filter}/>}</div></div></div></>
}
const update=p=>root.render(<App {...p}/>)
update(initial)
return {update,close:()=>{controller.abort();root.unmount()}}
}





const defaults={enabled:true,subagentTelemetry:true,systemFont:false,motion:true,sidebar:true,context:true,speed:true,icons:false,mono:false,privateName:false,accountCard:true,days:1,interval:15,auto:true,channel:"stable",autoInstallUpdates:false,diagnostics:false}
function prefs(){
 try{return {...defaults,...JSON.parse(localStorage.ptPreferences||'{}'),days:Number(localStorage.ptDays)||1,interval:Number(localStorage.ptInterval??15)}}catch{return defaults}
}
globalThis.__ptUpdateDue=()=>{
 const {enabled,auto,channel}=prefs();if(!enabled||!auto)return false
 const now=Date.now()
 const interval=globalThis.__ptNews?.status==='ahead'?300000:43200000
 if(localStorage.ptChannel===channel&&localStorage.ptCheckedVersion===version&&now-Number(localStorage.ptLastCheck||0)<interval)return false
 localStorage.ptChannel=channel;localStorage.ptCheckedVersion=version
 localStorage.ptLastCheck=now
 return channel
}
globalThis.__ptUpdateResult=info=>{
 if(info.error||info.channel!==prefs().channel)return
 globalThis.__ptNews=info
 localStorage.ptNews=JSON.stringify({version,info})
 localStorage.ptLastCheck=Date.now()
 document.dispatchEvent(new Event('pt-news'))
}
globalThis.__ptNews=null
try{
 const cached=JSON.parse(localStorage.ptNews||'null')
 if(cached?.info?.channel===prefs().channel&&cached?.version===version&&cached.info?.status&&Date.now()-Number(localStorage.ptLastCheck||0)<43200000)globalThis.__ptNews=cached.info
}catch{}
globalThis.__ptVersion=version
globalThis.__ptJob=null
globalThis.__ptCommand=null
globalThis.__ptProgress=state=>{
 globalThis.__ptJob=state
 document.dispatchEvent(new Event('pt-progress'))
}
globalThis.__ptUpdateSnapshot=()=>{
 const {enabled,auto,channel,autoInstallUpdates}=prefs()
 const {tag,newer,installable,channel:source}=globalThis.__ptNews||{}
 return {options:{enabled,auto,channel,autoInstallUpdates},info:{tag,newer,installable,channel:source},command:globalThis.__ptCommand,
 busy:!!document.querySelector('[data-testid="stop-button"],button[aria-label*="停止生成"],button[aria-label*="停止响应"],button[aria-label*="Stop generating"],[data-thread-status="running"]')}
}

globalThis.__ptTrackAgents=()=>prefs().subagentTelemetry
import {renderAgents} from './subagents.jsx'
globalThis.__ptRenderAgents=renderAgents

// CONTEXT
