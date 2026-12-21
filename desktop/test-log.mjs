import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {runInNewContext} from 'node:vm'
import {fetchRates,parseRates} from './dist/backend/pricing.mjs'
import {desktopPages} from './dist/backend/targets.mjs'
const main={type:'page',id:'AA',url:'app://-/index.html'}
const candidates=['/avatar-overlay','/chatgpt/quick-chat-prewarm','/chatgpt/quick-chat','/thread/example']
  .map(route=>({...main,url:main.url+'?initialRoute='+encodeURIComponent(route)}))
assert.deepEqual(desktopPages([...candidates,{...main,type:'worker'},{...main,url:'https://example.org/index.html'},main]),[main,candidates[3]])
const live=process.argv[2]
const home=live?null:fs.mkdtempSync(path.join(os.tmpdir(),'powertools-test-'))
try{
  if(home)process.env.CODEX_HOME=home
  const {default:make,stats}=await import('./dist/backend/main.mjs')
  const backend=make()
  const day=live?process.argv[3]:'2025/01/03',id=live||randomUUID()
  const call=async kind=>(await backend.inspect({id,day,kind}))?.result
  assert.equal(await backend.inspect({id:'../../bad',day,kind:'context'}),null)
  assert.equal(await backend.inspect({id,day,kind:'open'}),null)
  if(home){
    const pricingDoc=[
      'Prices per 1M tokens. Short for requests with up to 272,000 input tokens.',
      '### Standard pricing data',
      '| Model | Short context input | Short context output | Short context cached input | Short context 30m write | Short context 12h write | Long context input | Long context output | Long context cached input | Long context 30m write | Long context 12h write |',
      '| gpt-test | $1 | $4 | $0.1 | $3 | $5 | $2 | $6 | $0.2 | $4 | $7 |',
      '| Model | Input | Output | Cached input |',
      ...[1,2,3,4].map(i=>'| gpt-unit-'+i+' | $2 | $8 | - |'),
      '### Fast pricing data','| Model | Input | Output | Cached input |','| gpt-test | $100 | $400 | $10 |',
      '### Ultrafast pricing data','| Model | Input | Output | Cached input |','| gpt-unit-1 | $50 | $200 | $1 |',
      '### Batch pricing data','#### Batch','| Model | Input | Output | Cached input |','| gpt-test | $0.5 | $2 | $0.05 |',
      '#### Flex','| Model | Input | Output | Cached input |','| gpt-unit-2 | $0.5 | $2 | $0.05 |',
      'Standard','','### Grouped Pricing Table data','','| Category | Model | Input | Output | Cached input | 30m write | 12h write |',
      '| Codex | gpt-example-codex | $2 | $8 | $0.2 | - | - |',
      'Fast','','### Grouped Pricing Table data','','| Category | Model | Input | Output | Cached input |',
      '| Codex | gpt-example-codex | $4 | $16 | $0.4 |'
    ].join('\n')
    assert.throws(()=>parseRates(pricingDoc.replace('Standard pricing','Fast pricing')))
    assert.throws(()=>parseRates(pricingDoc.replace('$0.1','-9')))
    assert.throws(()=>parseRates(pricingDoc.replace('#### Flex','#### Other')))
    assert.throws(()=>parseRates(pricingDoc.replace('Ultrafast pricing','Other pricing')))
    assert.throws(()=>parseRates(pricingDoc.replace('$400','$?')))
    const sampleRates=await fetchRates(async (url,options)=>{
      assert.equal(url,'https://developers.openai.com/api/docs/pricing.md')
      assert.equal(options.credentials,'omit')
      assert.equal(options.redirect,'error')
      return new Response(pricingDoc)
    })
    assert.equal(sampleRates.rates['gpt-example-codex'].short[0],2)
    assert.equal(sampleRates.tiers.fast['gpt-example-codex'].short[0],4)
    const lib=fs.readFileSync(new URL('pricing.js',import.meta.url),'utf8').replace('/*RATES*/{}','sampleRates')
    const prefs={basis:'custom'}
    const vm={sampleRates,prefs,stored:()=>null,num:n=>Number.isFinite(n)&&n>=0}
    const estimate=runInNewContext(lib+'\ncharge',vm)
    const u={model:'gpt-test',input:272000,output:10,cached:100,written:20}
    assert.equal(estimate(u),(272000-120+40+10+60)/1e6)
    assert.equal(estimate({...u,input:272001}),((272001-120)*2+60+20+80)/1e6)
    assert.equal(estimate({...u,input:544000,output:20,cached:200,written:40},false),estimate(u)*2)
    assert.equal(estimate({...u,model:'codex-auto-review'}),null)
    assert.equal(estimate({...u,tier:'fast',written:0}),((272000-100)*100+4000+1000)/1e6)
    assert.equal(estimate({...u,tier:'fast'}),null)
    assert.equal(estimate({...u,tier:'ultrafast'}),null)
    assert.equal(estimate({...u,tier:'batch',written:0}),((272000-100)*.5+20+5)/1e6)
    assert.equal(estimate({...u,tier:'flex',written:0}),null)
    assert.equal(estimate({...u,tier:'unknown'}),null)
    assert.equal(estimate({...u,invalidWrites:true}),null)
    assert.equal(estimate({...u,cached:271999}),null)
    assert.equal(estimate({...u,w12:21}),null)
    const mixed={...u,w30:8,w12:12}
    const known=(272000-120+40+10+8*3+12*5)/1e6
    assert.equal(estimate(mixed),known)
    prefs.writeTTL='12h'
    assert.equal(estimate(mixed),known)
    assert.equal(estimate({...u}),(272000-120+40+10+100)/1e6)
    prefs.writeTTL='skip'
    assert.equal(estimate({...u}),null)
    assert.equal(estimate(mixed),known)
    prefs.writeTTL='30m'
    const legacy=runInNewContext(lib+'\ncharge',{...vm,stored:k=>k==='codex-powertools.prices.v1'?{'gpt-test':[1,1,1,1]}:null})
    assert.equal(legacy({...u}),272010/1e6)
    assert.equal(legacy({...u,tier:'fast',written:0}),estimate({...u,tier:'fast',written:0}))
    assert.equal(legacy(mixed),null)
    const real=JSON.parse(fs.readFileSync(new URL('assets/openai-prices.json',import.meta.url),'utf8'))
    assert.ok(runInNewContext(lib+'\nvalidRates(sampleRates)',{...vm,sampleRates:real}))
    console.log('OK: five service tiers, mixed lifetimes, custom rates, threshold, grouped models, malformed source')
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
    assert.equal(r.rounds[0].parts,undefined)
    assert.deepEqual(stats(file,1000).rounds[0].parts,[{model:'mock',tier:'standard',long:false,input:1600,cached:800,written:0,w30:0,w12:0,output:400}])
    assert.equal(stats(file,799).rounds[0].parts[0].long,true)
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
    const {scan,createHistory,readIndex,writeIndex,updateReport}=await import('./dist/backend/analytics.mjs')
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
    assert.equal(report.sessions.find(s=>s.cli).source,'cli')
    assert.equal(report.sessions.find(s=>s.current).source,'desktop')
    assert.equal(report.sessions.filter(s=>s.current).length,1)
    assert.equal(report.quota.windows[0].reset,1700005500000)
    assert.equal(report.rows.filter(r=>r.model==='gpt-local').length,1)
    assert.ok(!/PRIVATE|secret|SECRET/.test(JSON.stringify(report)))
    assert.ok(!JSON.stringify(report).includes(id))
    assert.deepEqual(snapshot().rows,report.rows)
    assert.deepEqual((await createHistory()(id)).rows,report.rows)
    const index=path.join(home,'cache','index.gz')
    writeIndex(index,cache)
    const {gunzipSync}=await import('node:zlib')
    const raw=gunzipSync(fs.readFileSync(index)).toString()
    assert.ok(!raw.includes(id)&&!raw.includes(home)&&!/PRIVATE|secret|SECRET|rollout-test-/.test(raw))
    const restored=readIndex(index)
    const first=updateReport(report)
    const current=scan(root,id,restored)
    assert.equal(restored.readBytes||0,0)
    const noChange=updateReport(current,null,first.version)
    assert.equal(noChange.unchanged,true)
    assert.equal(noChange.rows,undefined)
    const offset=fs.statSync(file).size
    record(40,'new-request',23000)
    const latest=scan(root,id,restored)
    assert.equal(restored.readBytes,fs.statSync(file).size-offset)
    assert.deepEqual(latest.rows,scan(root,id).rows)
    const delta=updateReport(latest,first,first.version)
    assert.ok(delta.keep>0)
    assert.deepEqual(delta.rows.concat(first.rows.slice(-delta.keep)),latest.rows)
    assert.ok(!updateReport(scan(root,id),first,'wrong-version').base)
    fs.writeFileSync(index,'corrupted')
    assert.equal(readIndex(index).size,0)
    fs.truncateSync(extra)
    assert.equal(snapshot().rows.length,23)
    fs.unlinkSync(extra)
    assert.equal(scan(root,id,restored).sessions.length,1)
    for(const [other,source] of [[{other:'guardian'},'review'],[{thread_spawn:{parent_thread_id:id}},'agent']]){
      add('session_meta',{source:{subagent:other},originator:'Codex Desktop',base_instructions:{text:'PRIVATE'}})
      add('token_usage_record',{model:'mock',response_id:'child-request',usage})
      add('event_msg',{type:'token_count',rate_limits:{secondary:{window_minutes:10080,used_percent:20}}})
      const fresh=scan(root,id,restored)
      assert.equal(fresh.sessions.filter(s=>s.source===source).length,1)
      assert.equal(fresh.quota.windows[0].min,300)
      assert.equal(fresh.quotas[source].windows[0].min,10080)
      assert.deepEqual(scan(root,'',restored).quotas,fresh.quotas)
      const old=[...restored.values()].find(c=>c.source===source)
      delete old.source
      const offset=old.offset
      restored.dirty=false
      const migrated=scan(root,id,restored)
      assert.deepEqual(migrated.rows,fresh.rows)
      assert.deepEqual(migrated.sessions,fresh.sessions)
      assert.equal(old.offset,offset)
      assert.equal(restored.dirty,true)
      assert.ok(!JSON.stringify(migrated).includes(id)&&!JSON.stringify(migrated).includes('PRIVATE'))
      fs.unlinkSync(extra)
      scan(root,id,restored)
    }
    console.log('OK: separate review/agent/CLI sources, global quota independent of selection, header-only cache migration')
    const sample=(sec,cached,input=20000,model='mock')=>write(sec,'token_usage_record',{
      response_id:'cache-'+sec,model,usage:{input_tokens:input,output_tokens:10,cached_input_tokens:cached}})
    sample(400,16000)
    scan(root,id,restored)
    writeIndex(index,restored)
    sample(405,0,20000,'another')
    sample(410,0)
    sample(420,0)
    sample(430,18000)
    sample(435,2000)
    sample(440,17000)
    write(445,'compacted',{message:'x'.repeat(140000)})
    sample(450,0)
    sample(460,18000)
    sample(465,0,5000)
    sample(470,18000)
    sample(780,0)
    const alerts=scan(root,id,readIndex(index)).rows.filter(r=>r.alert)
    assert.deepEqual(alerts.map(r=>r.alert),['命中骤降','连续未命中','缓存清空'])
    assert.equal(alerts.at(-1).previousHit,80)
    write(800,'event_msg',{type:'task_started',turn_id:id,model_context_window:1000000})
    write(801,'event_msg',{type:'thread_settings_applied',thread_settings:{model:'gpt-test',service_tier:'priority'}})
    scan(root,id,restored)
    writeIndex(index,restored)
    const rawRequest={input_tokens:12000,output_tokens:50,input_tokens_details:{
      cached_tokens:4000,cache_write_tokens:7000,cache_write_tokens_details:{ttl_30m_tokens:3000,ttl_12h_tokens:4000}}}
    write(802,'token_usage_record',{model:'gpt-test',usage:{...usage,cache_write_input_tokens:0}})
    write(803,'token_usage_record',{model:'gpt-test',service_tier:'default',usage:rawRequest})
    write(804,'token_usage_record',{model:'gpt-test',service_tier:'default',usage:{...usage,cache_write_input_tokens:10}})
    write(805,'event_msg',{type:'task_complete'})
    write(806,'token_usage_record',{model:'gpt-review',usage})
    write(807,'token_usage_record',{model:'gpt-test',service_tier:'ultrafast',usage})
    write(808,'token_usage_record',{model:'gpt-test',service_tier:'flex',usage:{...rawRequest,cache_write_input_tokens:4}})
    const tail=scan(root,id,readIndex(index)).rows.slice(0,6).reverse()
    assert.deepEqual(tail.map(r=>[r.tier,r.tierSource]),[['fast','session'],['standard','request'],['standard','request'],['standard','assumed'],['ultrafast','request'],['flex','request']])
    assert.equal(tail[5].invalidWrites,true)
    assert.deepEqual([tail[1].cached,tail[1].w30,tail[1].w12],[4000,3000,4000])
    const parts=stats(file,272000).rounds.at(-1).parts
    assert.deepEqual(parts.map(p=>p.tier),['fast','standard'])
    assert.equal(estimate(tail[1]),(1000+200+400+9000+20000)/1e6)
    const subtotal=parts.reduce((s,p)=>s+estimate(p,p.long),0)
    assert.ok(subtotal>0&&Math.abs(subtotal-tail.slice(0,3).reduce((s,r)=>s+estimate(r),0))<1e-12)
    console.log('OK: response overrides session, split writes, restored tier, review isolation, round subtotal')
    console.log('OK: cache alerts, persisted baseline, model isolation, compaction, shrink and long gap')
    console.log('OK: restart cache, unchanged zero bytes, append delta, truncation, delete, bad cache, no private strings')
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
