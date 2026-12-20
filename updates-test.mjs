import assert from 'node:assert/strict'
import {compareVersions,checkUpdates} from './lib/updates.mjs'
assert.equal(compareVersions('v1.10.0','1.9.9'),1)
assert.equal(compareVersions('1.0.0-beta','1.0.0'),-1)
const fake=tag_name=>()=>Response.json({tag_name,body:'test'})
assert.equal((await checkUpdates(fake('v999.0.0'))).newer,true)
assert.equal((await checkUpdates(fake('v0.0.0'))).newer,false)
assert.ok((await checkUpdates(fake('bad'))).error)
assert.ok((await checkUpdates(()=>Promise.reject())).error)
