import {strict as assert} from 'node:assert'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {createHash} from 'node:crypto'
import {checkUpdates,current,assetName} from './lib/updates.mjs'
import {createActivityProbe,canAutoInstallUpdate,createInstaller} from './lib/hot.mjs'
import {fetchBundle} from './lib/install.mjs'
const major=Number(current.split('.')[0])
const tag='v'+major+'.9999.1'
const bytes=Buffer.from('fixture')
const sha=createHash('sha256').update(bytes).digest('hex')
const fake=hash=>async url=>new Response(url.endsWith('sha256')?hash:bytes)
assert.deepEqual(await fetchBundle(tag,fake(sha)),bytes)
await assert.rejects(fetchBundle(tag,fake('0'.repeat(64))),/校验失败/)
await assert.rejects(fetchBundle('../bad',fake(sha)))
const beta=await checkUpdates(async()=>Response.json([{tag_name:tag},{tag_name:tag+'-beta.1'},{tag_name:'v999.0.0',draft:true}]),'beta')
assert.equal(beta.tag,tag)
const info={tag,channel:'stable',newer:true,installable:true}
const options={enabled:true,auto:true,autoInstallUpdates:true,channel:'stable'}
assert(!canAutoInstallUpdate(options,{...info,tag:'v'+(major+1)+'.0.0'},false))
assert(!canAutoInstallUpdate({...options,auto:false},info,false))
let clock=0,active=true,installed=0,started=0,command
const run=async()=>({info,options,command})
const installer=createInstaller('.',()=>installed++,{busy:()=>active,now:()=>clock,install:async()=>{started++;return 'ready'}})
await installer.tick(run);clock=16000;await installer.tick(run)
assert.equal(started,0)
active=false;await installer.tick(run);clock+=16000;await installer.tick(run)
assert.equal(started,1)
active=true;await installer.tick(run);assert.equal(installed,0)
active=false;await installer.tick(run);clock+=16000;await installer.tick(run)
assert.equal(installed,1)
options.autoInstallUpdates=false
command={id:'test',tag}
await installer.tick(run);await installer.tick(run);await installer.tick(run)
assert.equal(installed,2)
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pt-idle-'))
const probe=createActivityProbe(dir)
const file=path.join(dir,'test.jsonl')
function write(type){fs.appendFileSync(file,JSON.stringify({type:'event_msg',payload:{type}})+'\n')}
write('task_started');assert(probe(Date.now()+60000))
write('task_complete');assert(probe());assert(!probe(Date.now()+60000))
fs.unlinkSync(file);fs.rmdirSync(dir)
console.log('Automatic, manual, busy, integrity and channel checks passed')
