import assert from 'node:assert/strict'
import {compareVersions,checkUpdates} from './lib/updates.mjs'
assert.equal(compareVersions('v1.10.0','1.9.9'),1)
assert.equal(compareVersions('1.0.0-beta','1.0.0'),-1)
const fake=tag_name=>()=>Response.json({tag_name,body:'test'})
assert.equal((await checkUpdates(fake('v999.0.0'))).newer,true)
assert.equal((await checkUpdates(fake('v0.0.0'))).newer,false)
assert.equal((await checkUpdates(fake('v0.0.0'))).status,'ahead')
const version=JSON.parse((await import('node:fs')).readFileSync(new URL('./package.json',import.meta.url))).version
assert.equal((await checkUpdates(fake('v'+version))).status,'current')
assert.equal((await checkUpdates(fake('v999.0.0'))).status,'available')
assert.ok((await checkUpdates(fake('bad'))).error)
assert.ok((await checkUpdates(()=>Promise.reject())).error)

// The log worker must not hold the process open after a single CDP probe.
import {createServer} from 'node:http'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
const local=createServer((req,res)=>res.end('[]'))
await new Promise(ok=>local.listen(0,'127.0.0.1',ok))
try{
 const {stderr}=await promisify(execFile)(process.execPath,['main.mjs',String(local.address().port),'--once'],{timeout:8000})
 assert.equal(stderr,'')
}finally{local.close()}
