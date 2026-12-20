// Exercise the real supervisor with a disposable pair of worker fixtures.
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {execFileSync} from 'node:child_process'
import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
import {current} from './lib/updates.mjs'
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pt-supervisor-'))
const tag='v'+(Number(current.split('.')[0])+1)+'.0.0'
const stage=tag+'-'+randomUUID()
const next=path.join(dir,'work','releases',stage)
const pointer=path.join(dir,'work','active.json')
fs.mkdirSync(path.join(dir,'lib'))
fs.mkdirSync(path.join(next,'lib'),{recursive:true})
for(const f of ['main.mjs','package.json','lib/updates.mjs'])fs.copyFileSync(f,path.join(dir,f))
fs.writeFileSync(path.join(next,'package.json'),JSON.stringify({version:tag.slice(1)}))
const ipc="import {parentPort,workerData} from 'node:worker_threads';"
fs.writeFileSync(path.join(dir,'lib/runtime.mjs'),ipc+`if(workerData.notice)console.log(workerData.notice.status)
else {parentPort.postMessage({ready:true});parentPort.postMessage({stage:'${stage}'})}`)
const candidate=path.join(next,'lib/runtime.mjs')
const run=()=>execFileSync(process.execPath,['main.mjs'],{cwd:dir,timeout:12000,stdio:['ignore','pipe','pipe']}).toString().trim()
fs.writeFileSync(candidate,"throw Error('Simulated startup failure')")
assert.equal(run(),'rolled-back')
assert(!fs.existsSync(pointer))
fs.writeFileSync(candidate,ipc+"parentPort.postMessage({ready:true});console.log(workerData.notice?.status||'restored')")
assert.equal(run(),'completed')
assert.equal(JSON.parse(fs.readFileSync(pointer)).active,stage)
assert.equal(run(),'restored')
fs.rmSync(dir,{recursive:true})
console.log('Supervisor rollback, commit and restart passed')
