import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {EventEmitter} from 'node:events'
import {PassThrough} from 'node:stream'
import {detect,target,sample} from './dist/backend/dubias.mjs'
import {generateChallenges} from './dist/backend/lmfpd.mjs'
import {createDetection,project} from './dist/backend/detection.mjs'
import {setImmediate as turn} from 'node:timers/promises'

const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pt-detection-test-')),file=path.join(dir,'test.jsonl')
const config=(model='gpt-5.4',model_provider_id='openai',reasoning_effort='high')=>{
  fs.appendFileSync(file,JSON.stringify({type:'event_msg',payload:{type:'thread_settings_applied',
    thread_settings:{model,model_provider_id,reasoning_effort,service_tier:'priority'}}})+'\n')
}
try{
  fs.writeFileSync(file,'{"type":"response_item","payload":{"type":"message","content":"private fixture"}}\n')
  assert.equal(target(file),null)
  config('gpt-5.4','custom')
  assert.equal(target(file),null)
  config('--other')
  assert.equal(target(file),null)
  config('gpt-5.4','openai','unsupported')
  assert.equal(target(file),null)
  config('gpt-5.4','openai','max')
  assert.equal(target(file).effort,'max')
  config()
  const t=target(file)
  assert.deepEqual(t,{model:'gpt-5.4',effort:'high',tier:'priority'})
  const calls=[]
  const services={
    sdk:{generateChallenges,loadDetector:async()=>({builtAt:'2026-01-01',analyze:answers=>{
      assert.equal(answers.length,3)
      assert.ok(answers.every(x=>x.text==='mock'&&x.expected_count>0))
      return {decision:'scored',used_outputs:3,results:[{display_name:'Demo',score:1,probability:.95,raw:'secret'}]}
    }})},
    binary:async()=>'mock',
    sample:async(exe,settings,prompt,cwd)=>{
      assert.deepEqual(settings,t);assert.equal(exe,'mock');assert.ok(fs.existsSync(cwd))
      assert.ok(!prompt.includes('private fixture'))
      calls.push(prompt);return 'mock'
    }
  }
  const progress=[]
  const result=project(await detect(t,new AbortController().signal,s=>progress.push(s),services))
  assert.equal(calls.length,3);assert.equal(progress.length,3)
  assert.equal(JSON.stringify(result).includes('secret'),false)
  const ac=new AbortController()
  await assert.rejects(detect(t,ac.signal,()=>ac.abort(),services),{name:'AbortError'})
  assert.equal(calls.length,3,'no extra calls after cancellation')
  const fakeChild=(type,check)=> (exe,args,opts)=>{
    check?.(args,opts)
    const proc=Object.assign(new EventEmitter(),{stdout:new PassThrough(),stderr:new PassThrough(),stdin:new PassThrough()})
    proc.kill=()=>proc.emit('close',1)
    proc.stdin.once('data',buf=>{
      assert.equal(buf.toString(),'numbers')
      setImmediate(()=>{
        proc.stdout.write(JSON.stringify({type:'item.completed',item:{type,text:'42'}})+'\n')
        proc.emit('close',0)
      })
    })
    return proc
  }
  const params=['mock',t,'numbers',dir,new AbortController().signal]
  assert.equal(await sample(...params,fakeChild('agent_message',(args,{cwd,env})=>{
    assert.equal(cwd,dir)
    for(const arg of ['--ignore-user-config','--ignore-rules','--ephemeral','--sandbox','read-only','--json',
        '--model',t.model,'model_reasoning_effort="high"','service_tier="fast"'])assert.ok(args.includes(arg))
    for(const key of ['OPENAI_API_KEY','CODEX_API_KEY','OPENAI_BASE_URL','CODEX_THREAD_ID','CODEX_SESSION_ID'])
      assert.ok(!(key in env))
  })),'42')
  assert.equal(await sample('mock',{...t,effort:'max'},'numbers',dir,new AbortController().signal,
    fakeChild('agent_message',args=>assert.ok(args.includes('model_reasoning_effort="max"')))),'42')
  await assert.rejects(sample(...params,fakeChild('command_execution')),/工具调用/)
  let count=0
  const d=createDetection(async(_,signal,progress)=>{
    count++;progress(1)
    return new Promise(resolve=>signal.addEventListener('abort',()=>resolve({error:'cancelled'}),{once:true}))
  })
  const cmd={seq:1,action:'start',id:'a',target:t,expires:Date.now()+12000}
  d.read('a',file,{...cmd,expires:Date.now()-30000})
  assert.equal(d.read('a',file).job,null)
  d.read('a',file,{...cmd,id:'b',seq:2})
  d.read('a',file,{...cmd,seq:3,target:{...t,effort:'low'}})
  d.read('a',file,{...cmd,seq:4},false)
  await turn();assert.equal(count,0)
  const start={...cmd,seq:5}
  assert.ok(d.read('a',file,start).job.busy)
  d.read('a',file,start)
  await turn();assert.equal(count,1)
  d.read('a',file,{seq:6,action:'stop'})
  await d.close()
  assert.equal(d.read('a',file).job.error,'cancelled')
  d.read('a',file,{...cmd,seq:7});await turn()
  assert.equal(d.read('b',file).job,null)
  await d.close();assert.equal(d.busy,false)
  config('gpt-5.4-mini')
  assert.equal(d.read('a',file,cmd).job,null)
  assert.equal(count,2)
  console.log('OK: real challenge generation, 3 simulated calls, scope, model, provider, redaction, duplicate start, stop and navigation')
}finally{
  fs.unlinkSync(file);fs.rmdirSync(dir)
}
