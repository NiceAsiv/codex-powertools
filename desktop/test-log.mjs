import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {desktopPages} from './dist/backend/targets.mjs'
const main={type:'page',id:'AA',url:'app://-/index.html'}
const candidates=['/avatar-overlay','/chatgpt/quick-chat-prewarm','/chatgpt/quick-chat','/thread/example']
  .map(route=>({...main,url:main.url+'?initialRoute='+encodeURIComponent(route)}))
assert.deepEqual(desktopPages([...candidates,{...main,type:'worker'},{...main,url:'https://example.org/index.html'},main]),[main,candidates[3]])
const live=process.argv[2]
const home=live?null:fs.mkdtempSync(path.join(os.tmpdir(),'powertools-test-'))
try{
  if(home)process.env.CODEX_HOME=home
  const {default:make}=await import('./dist/backend/main.mjs')
  const backend=make()
  const day=live?process.argv[3]:'2025/01/03',id=live||randomUUID()
  const call=async kind=>(await backend.inspect({id,day,kind}))?.result
  assert.equal(await backend.inspect({id:'../../bad',day,kind:'context'}),null)
  assert.equal(await backend.inspect({id,day,kind:'open'}),null)
  if(home){
    const dir=path.join(home,'sessions',day)
    fs.mkdirSync(dir,{recursive:true})
    const file=path.join(dir,'rollout-test-'+id+'.jsonl')
    const write=(sec,type,payload)=>fs.appendFileSync(file,JSON.stringify({timestamp:new Date(1700000000000+sec*1000).toISOString(),type,payload})+'\n')
    write(0,'session_meta',{base_instructions:{text:'synthetic instructions'}})
    write(0,'event_msg',{type:'task_started',model_context_window:10000,turn_id:id})
    write(1,'response_item',{type:'message',role:'user',content:[{type:'input_text',text:'TEST_PRIVATE_MESSAGE hidden'}]})
    const usage={total_tokens:1000,input_tokens:800,cached_input_tokens:400,output_tokens:200,reasoning_output_tokens:45}
    const record=(t,name,total)=>write(t,'token_usage_record',{response_id:name,model:'mock',usage,thread_token_usage:{...usage,total_tokens:total}})
    record(2,'one',1000);record(2,'one',1000)
    const step=(t,n,end)=>write(t,'response_item',{type:end?'function_call_output':'function_call',call_id:n})
    step(2,'a');step(3,'b');step(4,'a',true);step(6,'b',true)
    record(10,'two',2000);write(11,'event_msg',{type:'task_complete',time_to_first_token_ms:1200})
    const r=await call('speed')
    assert.equal(r.steps,2);assert.equal(r.elapsed,6000);assert.equal(r.tools,4000)
    assert.equal(r.total,2000);assert.equal(r.peak,100);assert.equal(r.series.at(-1).speed,50)
    assert.equal(r.ttft,1200)
    assert.equal(r.rounds[0].requests,2)
    assert.equal(r.rounds[0].duration,11000)
    const c=await call('context')
    assert.equal(c.total,1000)
    assert.equal(c.categories.reduce((s,v)=>s+v.tokens,0),1000)
    assert.ok(!JSON.stringify([c,r]).includes('TEST_PRIVATE_MESSAGE'))
    write(13,'event_msg',{type:'task_started',model_context_window:10000})
    for(let i=0;i<18;i++)record(15+i,'s'+i,(3+i)*1000)
    assert.equal((await call('speed')).series.length,14)
    const end=(await call('speed')).total
    fs.appendFileSync(file,'{"type":"token_usage_record"')
    assert.equal((await call('speed')).total,end)
    const {scan,createHistory}=await import('./dist/backend/analytics.mjs')
    const root=path.join(home,'sessions'),cache=new Map()
    const snapshot=()=>scan(root,id,cache)
    assert.equal(snapshot().rows.length,20)
    fs.appendFileSync(file,'}\n')
    write(34,'event_msg',{type:'token_count',rate_limits:{primary:{window_minutes:300,used_percent:12,resets_at:1700005500},plan_type:'plus',credits:'secret'},info:{last_token_usage:usage,total_token_usage:usage}})
    write(35,'event_msg',{type:'error',message:'429 SECRET_TEXT'})
    write(36,'event_msg',{type:'retry'})
    const extra=path.join(dir,'rollout-test-'+id+'_'+randomUUID()+'.jsonl')
    const add=(type,payload)=>fs.appendFileSync(extra,JSON.stringify({type,timestamp:'2025-01-03T11:22:33Z',payload})+'\n')
    add('session_meta',{cwd:'C:\\PRIVATE_USER_PATH\\example',source:'cli'})
    add('turn_context',{model:'gpt-local'})
    for(let i=0;i<2;i++)add('event_msg',{type:'token_count',info:{last_token_usage:usage,total_token_usage:usage}})
    const report=snapshot()
    assert.equal(report.rows.length,23)
    assert.equal(report.sessions.length,2)
    assert.equal(report.rows.find(r=>r.kind==='error').reason,'额度或频率限制')
    assert.equal(report.sessions.find(s=>s.cli).project,'example')
    assert.equal(report.sessions.filter(s=>s.current).length,1)
    assert.equal(report.quota.windows[0].reset,1700005500000)
    assert.equal(report.rows.filter(r=>r.model==='gpt-local').length,1)
    assert.ok(!/PRIVATE|secret|SECRET/.test(JSON.stringify(report)))
    assert.ok(!JSON.stringify(report).includes(id))
    assert.deepEqual(snapshot().rows,report.rows)
    assert.deepEqual((await createHistory()(id)).rows,report.rows)
    fs.truncateSync(extra)
    assert.equal(snapshot().rows.length,22)
    console.log('OK: history worker, dual IDs, partial lines, CLI, legacy snapshots, quotas, privacy, truncation')
    console.log('OK: scope, duplicates, overlap, incremental refresh, partial records, context sum, privacy')
  }else{
    const s=await call('speed'),c=await call('context')
    assert.ok(s.steps>0 && s.series.length<=14 && s.last>0 && s.model)
    assert.ok(c.total>0 && c.categories.length>0)
    assert.equal(c.categories.reduce((n,k)=>n+k.tokens,0),c.total)
    console.log('Read-only sample: stats='+s.series.length+', categories='+c.categories.length+', sum valid, matched usage='+(s.last===c.total))
  }
} catch(error) { console.error(error);process.exitCode=1 }
finally {
  if(home && path.dirname(home)===path.resolve(os.tmpdir()) && path.basename(home).startsWith('powertools-test-'))fs.rmSync(home,{recursive:true})
}
process.exit(process.exitCode||0)
