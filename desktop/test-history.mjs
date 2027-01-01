// Sequential file fixture. No Codex installation, network or real logs required.
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {randomUUID} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {scan,readIndex,writeIndex,updateReport,packReport} from './dist/backend/analytics.mjs'
import {stats} from './dist/backend/main.mjs'

const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'pt-history-'))
const dir=path.join(tmp,'sessions'),folder=path.join(dir,'2026','01','01')
const file=()=>path.join(folder,'rollout-fixture-'+randomUUID()+'.jsonl')
const log=file(),branch=file(),index=path.join(tmp,'index.gz')
const line=(n,type,payload)=>JSON.stringify({timestamp:new Date(Date.UTC(2026,0,1)+1000*n),type,payload})+'\n'
const usage=n=>line(n,'token_usage_record',{response_id:'r'+n,model:'test',usage:{
  input_tokens:n===0?8888:1,output_tokens:1,cached_input_tokens:0}})
try{
  fs.mkdirSync(folder,{recursive:true})
  fs.writeFileSync(log,line(-1,'session_meta',{cwd:'C:\\private\\Orbit'}))
  fs.appendFileSync(log,line(-1,'response_item',{type:'message'}).trimEnd()+' '.repeat(160)+'\n')
  for(let n=0;n<60000;n+=1000)fs.appendFileSync(log,Array.from({length:1000},(_,i)=>usage(n+i)).join(''))
  fs.appendFileSync(log,usage(60000)+line(60001,'event_msg',{type:'task_complete',turn_id:'unique'}))
  fs.writeFileSync(branch,line(60002,'session_meta',{cwd:'D:\\private\\Orbit'})+usage(58000)+usage(60003))
  const cache=new Map(),base=updateReport(scan(dir,'',cache))
  assert.equal(base.rows.length,60002)
  assert.equal(base.rows.at(-1).input,8888)
  assert.equal(base.rows.reduce((n,r)=>n+r.total,0),60002*2+8887)
  assert.equal(base.integrity.duplicates,1)
  assert.equal(base.integrity.malformed,0)
  assert.equal(base.omitted,0)
  assert.equal(new Set(base.sessions.map(s=>s.projectKey)).size,2)
  assert.equal(new Set(base.sessions.map(s=>s.project)).size,1)
  const packed=updateReport(base,null,null,true)
  const json=gunzipSync(Buffer.from(packed.gzip,'base64')).toString()
  assert.ok(!json.includes('private'))
  assert.equal(JSON.parse(json).rows.length,60002)
  assert.equal(packed.version,base.version)
  assert.deepEqual({...JSON.parse(json),at:packed.at,version:packed.version},JSON.parse(JSON.stringify(base)))
  assert.ok(packed.gzip.length<json.length/2)
  writeIndex(index,cache)
  const hot=readIndex(index)
  assert.ok([...hot.values()].every(c=>!c.seen))
  assert.ok(updateReport(scan(dir,'',hot),null,base.version).unchanged)
  assert.equal(hot.readBytes||0,0)
  const change=usage(60004)+line(60005,'event_msg',{type:'turn_failed',turn_id:'new'})
  fs.appendFileSync(log,change)
  const refreshed=scan(dir,'',hot)
  const delta=updateReport(refreshed,base,base.version)
  assert.equal(hot.readBytes,Buffer.byteLength(change))
  assert.equal(delta.keep,60002)
  assert.equal(delta.keepOutcomes,1)
  assert.equal(delta.rows.length,2)
  assert.equal(delta.outcomes.length,1)
  assert.equal(packReport(delta),delta)
  assert.ok(delta.rows[0].turnOnly)
  assert.equal(delta.outcomes[0].ok,false)
  assert.deepEqual(delta.outcomes.concat(base.outcomes.slice(-delta.keepOutcomes)),refreshed.outcomes)
  assert.equal(delta.rows.concat(base.rows.slice(-delta.keep)).at(-1).total,8889)
  console.log('OK: 60,002 unique requests, full total and oldest record, same basename, compressed transfer, warm cache and incremental outcomes')
  const replay=file()
  const snapshot=(n,total,input)=>line(n,'event_msg',{type:'token_count',model_context_window:10000,
    info:{last_token_usage:{input_tokens:input,output_tokens:1},total_token_usage:{total_tokens:total}}})
  fs.writeFileSync(replay,snapshot(1,101,100)+snapshot(2,203,101)+snapshot(3,101,100))
  assert.equal(stats(replay).steps,2)
  fs.appendFileSync(replay,snapshot(4,151,49)+snapshot(5,203,51))
  const current=stats(replay),restored=scan(dir,'',hot).rows.filter(r=>r.t<Date.UTC(2026,0,1)+6000&&r.model==='未知模型')
  assert.equal(current.steps,4)
  assert.equal(current.total,305)
  assert.equal(current.output,4)
  assert.equal(restored.length,4)
  assert.equal(restored.reduce((sum,r)=>sum+r.total,0),current.total)
  console.log('OK: nonconsecutive legacy replay, divergent totals and agreement between popover and history')
}finally{
  fs.rmSync(tmp,{recursive:true,force:true})
}
