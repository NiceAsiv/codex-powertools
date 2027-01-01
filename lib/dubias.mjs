import {spawn,execFile} from 'node:child_process'
import {promisify} from 'node:util'
import path from 'node:path'
import fs from 'node:fs'
import os from 'node:os'
import {sessionLines} from './session-lines.mjs'
const exec=promisify(execFile)
const effortPattern=/^(none|minimal|low|medium|high|xhigh|max)$/
export function target(file){
 if(!file)return null
 const rows=sessionLines(file,{settingsOnly:true})
 const s=rows.findLast(x=>x.payload.type==='thread_settings_applied')?.payload
 if(s?.model_provider_id!=='openai'||typeof s.model!=='string'||!/^[\w][\w.-]{0,99}$/.test(s.model))return null
 if(s.reasoning_effort!=null&&!effortPattern.test(s.reasoning_effort))return null
 if(s.service_tier!=null&&!['priority','fast','default','standard','auto'].includes(s.service_tier))return null
 return {model:s.model,effort:s.reasoning_effort??null,
   tier:s.service_tier==='priority'||s.service_tier==='fast'?'priority':null}
}
async function binary(){
 const opts={windowsHide:true,timeout:15000}
 const bundled=path.resolve(path.dirname(process.execPath),'../../codex.exe')
 let exe=bundled
 if(!fs.existsSync(exe)){
 const ps=path.join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe')
 const {stdout}=await exec(ps,['-NoProfile','-Command',"(Get-AppxPackage OpenAI.Codex | Select-Object -First 1).InstallLocation"],opts)
 if(!stdout.trim())throw Error('未找到商店版 Codex')
 exe=path.join(stdout.trim(),'app/resources/codex.exe')
 }
 const status=await exec(exe,['login','status'],opts).catch(()=>null)
 if(!status||!/ChatGPT/i.test(status.stderr+status.stdout))throw Error('请先在 Codex 中使用 ChatGPT 登录')
 return exe
}
export function sample(exe,t,prompt,cwd,signal,launch=spawn){
 signal.throwIfAborted()
 const args=['exec','--ignore-user-config','--ignore-rules','--ephemeral','--skip-git-repo-check','--sandbox','read-only','--json','--model',t.model]
 if(effortPattern.test(t.effort))args.push('-c','model_reasoning_effort="'+t.effort+'"')
 if(t.tier==='priority')args.push('-c','service_tier="fast"')
 args.push('-')
 return new Promise((resolve,reject)=>{
 const env={...process.env}
 for(const k of ['OPENAI_API_KEY','CODEX_API_KEY','OPENAI_BASE_URL','CODEX_THREAD_ID','CODEX_SESSION_ID'])delete env[k]
 const child=launch(exe,args,{cwd,env,windowsHide:true,signal,timeout:180000})
 let buf='',text='',invalid=false
 child.stdin.on('error',()=>{});child.stdin.end(prompt)
 child.stderr.resume()
 child.stdout.setEncoding('utf8').on('data',chunk=>{
 buf+=chunk
 if(buf.length>1000000){invalid=true;child.kill();return}
 const lines=buf.split('\n');buf=lines.pop()
 for(const line of lines){
 let e;try{e=JSON.parse(line)}catch{continue}
 if(e.type==='item.completed'&&e.item?.type==='agent_message')text=e.item.text
 if(['command_execution','mcp_tool_call','web_search','collab_tool_call'].includes(e.item?.type)){invalid=true;child.kill()}
 }
 })
 child.once('error',()=>reject(Error('无法运行 Codex 检测进程')))
 child.once('close',code=>!code&&text&&!invalid?resolve(text):reject(Error(invalid?'检测包含工具调用，已停止':'Codex 未返回有效回答，请检查模型权限、网络或额度')))
 })
}
export async function detect(t,signal,progress,services={}){
 signal.throwIfAborted()
 const {generateChallenges,loadDetector}=services.sdk||await import('./lmfpd.mjs')
 signal.throwIfAborted()
 const exe=await (services.binary||binary)()
 signal.throwIfAborted()
 const detector=await loadDetector().catch(()=>{throw Error('参考库加载失败，请检查网络后重试')})
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pt-dubias-'))
 try{
 const answers=[]
 for(const c of generateChallenges(3)){
 signal.throwIfAborted()
 progress('采样 '+(answers.length+1)+' / 3')
 signal.throwIfAborted()
 const text=await (services.sample||sample)(exe,t,c.prompt,dir,signal)
 answers.push({text,expected_count:c.expected_count})
 }
 signal.throwIfAborted()
 const a=detector.analyze(answers)
 return {date:detector.builtAt,used:a.used_outputs,decision:a.decision,results:a.results.slice(0,5)}
 }finally{try{fs.rmdirSync(dir)}catch{}}
}
export function summary(job,id,t){
 if(!t)return null
 if(job.model!==t.model||job.thread&&(job.thread!==id||job.effort!==t.effort||job.tier!==t.tier))return {model:t.model}
 const top=job.result?.results[0]
 return {model:t.model,legacy:!job.thread,start:job.start,busy:job.busy,status:job.status,used:job.result?.used,
 candidate:top?.display_name||top?.model,probability:top?.probability}
}
export function tester(root){
 const saved=path.join(root,'work','dubias-last.json')
 let job={},controller
 try{
 const last=JSON.parse(fs.readFileSync(saved,'utf8'))
 if(last.result&&Array.isArray(last.result.results)&&typeof last.result.date==='string'&&last.result.results.every(x=>Number.isFinite(x.score)))job={...last,busy:false,status:'上次检测'}
 }catch{}
 return {summary(id,file){return summary(job,id,target(file))},get busy(){return !!job.busy},stop(){controller?.abort()},async tick(run,id,file){
 const cmd=await run('globalThis.__ptDubiasCommand?.()')
 if(!cmd)return
 const t=target(file)
 if(cmd.action==='stop')controller?.abort()
 if(cmd.action==='start'&&t&&!job.busy&&cmd.id===id&&cmd.model===t.model){
 controller=new AbortController()
 const signal=controller.signal
 job={busy:true,thread:id,...t,start:Date.now(),status:'正在加载参考库'}
 detect(t,signal,s=>job.status=s).then(result=>{job.result=result;job.status='检测完成'},e=>{job.status=signal.aborted?'检测已取消':e.message}).finally(()=>{job.busy=false
 job.seconds=Math.round((Date.now()-job.start)/1000)
 if(job.result)try{
 fs.mkdirSync(path.dirname(saved),{recursive:true})
 fs.writeFileSync(saved,JSON.stringify(job))
 }catch{}})
 }
 await run('globalThis.__ptDubiasReceive?.('+JSON.stringify({id,t,job})+')')
 }}
}
