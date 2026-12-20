import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {current,isSameMajorVersion,compareVersions,validTag} from './updates.mjs'
import {prepare} from './install.mjs'

// Like agy-powertools native-ui.js, only attempt one automatic install per version.
export function canAutoInstallUpdate(options,info,busy){
 return options.enabled&&options.auto&&options.autoInstallUpdates===true&&info?.installable&&
 info.newer&&isSameMajorVersion(current,info.tag)&&!busy
}
export function createActivityProbe(dir=path.join(process.env.CODEX_HOME||path.join(os.homedir(),'.codex'),'sessions')){
 const cache=new Map()
 return (now=Date.now())=>{
 try{
 for(const name of fs.readdirSync(dir,{recursive:true})){
 if(!name.endsWith('.jsonl'))continue
 const file=path.join(dir,name),{mtimeMs,size}=fs.statSync(file)
 if(now-mtimeMs<30000)return true
 if(now-mtimeMs>86400000&&!cache.get(name)?.active)continue
 const stamp=mtimeMs+':'+size
 if(cache.get(name)?.stamp!==stamp){
 const fd=fs.openSync(file,'r')
 let active=true
 try{
 let end=size,tail=''
 const buf=Buffer.alloc(65536)
 scan:while(end>0){
 const count=Math.min(end,buf.length)
 end-=count
 if(fs.readSync(fd,buf,0,count,end)!==count)return true
 const lines=(buf.toString('latin1',0,count)+tail).split('\n')
 tail=end?lines.shift().slice(0,4096):''
 for(let i=lines.length-1;i>=0;i--){
 const line=lines[i]
 if(!line.includes('"event_msg"'))continue
 const event=line.match(/"payload"\s*:\s*\{\s*"type"\s*:\s*"(task_started|task_complete|turn_aborted)"/)
 if(event){active=event[1]==='task_started';break scan}
 }
 }
 }finally{fs.closeSync(fd)}
 cache.set(name,{stamp,active})
 }
 if(cache.get(name).active)return true
 }
 return false
 }catch{return true}
 }
}

export function createInstaller(root,activate,{busy=createActivityProbe(),install=prepare,now=Date.now,blocked=''}={}){
 let job=null,quietSince=null,attempted=blocked,last='',sent='',state=null
 const status=(status,message)=>{state={status,message,tag:job?.tag}}
 async function start(){
 const request=job
 request.started=true
 status('preparing')
 try{
 const stage=await install(root,request.tag,request.channel,phase=>{if(job===request)status(phase)})
 if(job===request)request.stage=stage
 }catch(e){if(job!==request)return;status('failed',String(e.message).slice(0,200));job=null}
 }
 return {async tick(run){
 const snapshot=await run('globalThis.__ptUpdateSnapshot?.()')
 if(!snapshot)return
 const {options,info,command}=snapshot
 const channel=options.channel==='beta'?'beta':'stable'
 const valid=info?.channel===channel&&info.installable&&validTag(info.tag)&&compareVersions(info.tag,current)===1
 if(!job&&valid){
 const manual=command?.tag===info.tag&&command.id!==last
 if(manual||attempted!==info.tag&&canAutoInstallUpdate(options,info,false)){
 if(manual)last=command.id
 job={tag:info.tag,manual,channel};quietSince=null
 }
 }
 if(job&&!job.manual&&command?.id!==last&&command?.tag===job.tag){job.manual=true;last=command.id}
 if(job&&!job.manual&&(!valid||job.tag!==info.tag||job.channel!==channel||!canAutoInstallUpdate(options,info,false))){
 job=null;status('idle')
 }
 if(job){
 const waiting=!job.manual&&(snapshot.busy||busy())
 if(waiting)quietSince=null
 else quietSince??=now()
 if(!job.manual&&(waiting||now()-quietSince<15000)){if(!job.started||job.stage)status('waiting')}
 else if(!job.started){attempted=job.tag;void start()}
 else if(job.stage){
 status('installing')
 await run('globalThis.__ptProgress?.('+JSON.stringify(state)+')')
 activate(job.stage);job=null
 return
 }
 }
 const next=JSON.stringify(state)
 if(state&&sent!==next){
 await run('globalThis.__ptProgress?.('+next+')');sent=next
 }
 }}
}
