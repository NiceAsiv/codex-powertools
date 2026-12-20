import {Worker} from 'node:worker_threads'
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {current,compareVersions,validTag} from './lib/updates.mjs'

const root=fileURLToPath(new URL('.',import.meta.url))
const args=process.argv.slice(2)
const pointer=path.join(root,'work','active.json')
function resolveStage(stage){
 if(!stage)return root
 const tag=stage.slice(0,-37)
 if(!validTag(tag)||!/^-[0-9a-f-]{36}$/.test(stage.slice(-37))||compareVersions(tag,current)<=0)throw Error('无效更新目录')
 const dir=path.join(root,'work','releases',stage)
 if('v'+JSON.parse(fs.readFileSync(path.join(dir,'package.json'),'utf8')).version!==tag)throw Error('更新版本不符')
 return dir
}
let active=null,previous=null
try{
 const saved=JSON.parse(fs.readFileSync(pointer,'utf8'))
 active=saved.active;previous=saved.previous
 resolveStage(active)
}catch{active=null}
function commit(next,old){
 fs.mkdirSync(path.dirname(pointer),{recursive:true})
 const tmp=pointer+'.'+process.pid+'.tmp'
 fs.writeFileSync(tmp,JSON.stringify({active:next,previous:old}))
 fs.renameSync(tmp,pointer)
 active=next;previous=old
}
function launch(stage,notice,testing=false){
 const worker=new Worker(path.join(resolveStage(stage),'lib/runtime.mjs'),{workerData:{args,root,notice}})
 let ended=false,ready=false
 const timer=testing?setTimeout(()=>fallback('等待界面就绪超时'),90000):null
 async function fallback(reason){
 if(ended)return
 ended=true;clearTimeout(timer)
 await worker.terminate()
 console.error(reason)
 if(testing||stage){
 if(!testing){try{resolveStage(previous)}catch{previous=null};commit(previous,null)}
 launch(active,{status:'rolled-back',message:'新版启动失败，已回退',blocked:stage.slice(0,-37)})
 }else process.exitCode=1
 }
 worker.on('error',e=>fallback(e.message))
 worker.on('exit',code=>{
 if(ended)return
 if(code||testing&&!ready)fallback('更新进程异常退出')
 })
 worker.on('message',async msg=>{
 if(ended)return
 if(msg.ready&&!ready){
 try{if(testing)commit(stage,active)}catch(e){return fallback(e.message)}
 ready=true;testing=false;clearTimeout(timer)
 }
 if(msg.stage&&ready){
 try{resolveStage(msg.stage)}catch(e){console.error(e.message);return}
 ended=true
 await worker.terminate()
 launch(msg.stage,{status:'completed',message:'已完成热更新'},true)
 }
 })
}
launch(active,null)
