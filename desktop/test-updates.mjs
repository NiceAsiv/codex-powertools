// Run after packaging. Offline, disposable fake previous installation. Never
// open a user's Codex, touch its config, or issue a real network request.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {setImmediate as turn} from 'node:timers/promises'
import {checkRelease,downloadRelease,digest,compare,unpack,verifyPackage} from './backend/release.mjs'

const here=fileURLToPath(new URL('.',import.meta.url))
const pkg=JSON.parse(fs.readFileSync(path.join(here,'dist/package.json')))
const version=pkg.version
const name='Codex-PowerTools-v'+version+'-Windows.zip'
const zip=fs.readFileSync(process.argv[2]||path.join(here,'../dist',name))
const sum=Buffer.from(digest(zip)+'  '+name+'\n')
const asset=(name,data)=>({name,state:'uploaded',size:data.length,digest:'sha256:'+digest(data),
  browser_download_url:'https://github.com/NiceAsiv/codex-powertools/releases/download/v'+version+'/'+name})
const release={tag_name:'v'+version,prerelease:false,draft:false,assets:[asset(name,zip),asset(name+'.sha256',sum)]}
const root=fs.mkdtempSync(path.join(os.tmpdir(),'powertools-release-'))
process.env.CODEX_HOME=root
const logs=path.join(root,'sessions')
const {createUpdater,storeFor,sessionsIdle,launch}=await import('./backend/updates.mjs')
let calls=0,clock=Date.now()
const api='https://api.github.com/repos/NiceAsiv/codex-powertools/releases/latest'
globalThis.fetch=async(url,options)=>{
  assert.equal(options.credentials,'omit')
  assert.equal(options.redirect,'manual')
  if(url===api){calls++;return Response.json(release)}
  if(url===release.assets[1].browser_download_url)return new Response(sum)
  if(url===release.assets[0].browser_download_url)return new Response(zip)
  throw Error('Unexpected URL')
}
const previous=version.split('.')[0]+'.0.0'
try{
  assert.ok(compare('0.10.10','0.10.9')>0)
  assert.ok(compare('1.0.0','1.2.0')<0)
  assert.throws(()=>compare('1.0.0-beta','1.0.0'))
  const info=await checkRelease()
  assert.deepEqual(await downloadRelease(info),zip)
  const pageFetch=async(url,opts)=>{
    if(url===api)return new Response(null,{status:403})
    if(url.endsWith('/releases/latest'))return Response.redirect('https://github.com/NiceAsiv/codex-powertools/releases/tag/v'+version)
    if(url.endsWith('/expanded_assets/v'+version))return new Response(release.assets.map(a=>
      '<li><a href="'+new URL(a.browser_download_url).pathname+'"></a><span>'+a.digest+'</span></li>').join(''))
    return fetch(url,opts)
  }
  const fallback=await checkRelease(pageFetch)
  assert.ok(fallback.viaPage)
  assert.deepEqual(await downloadRelease(fallback,pageFetch),zip)
  await assert.rejects(checkRelease(async()=>Response.redirect('https://example.com/tag/v'+version),true))
  await assert.rejects(checkRelease(async(url,o)=>url.includes('/expanded_assets/')?new Response('no digests'):pageFetch(url,o),true))
  console.log('OK: rate-limited API, own release page digests and invalid release pages')
  for(const change of [{prerelease:true},{draft:true},{tag_name:'v../../file'},{assets:[]},
    {assets:[...release.assets,release.assets[0]]},{assets:[{...release.assets[0],browser_download_url:'https://example.com'},release.assets[1]]}]){
    await assert.rejects(checkRelease(async()=>Response.json({...release,...change})))
  }
  await assert.rejects(downloadRelease(info,async()=>Response.redirect('https://example.com/file')),/redirect/)
  await assert.rejects(downloadRelease(info,async()=>new Response('x')),/hash/)
  const corrupt=Buffer.from(zip)
  corrupt[zip.indexOf('LICENSE')+10]^=1
  await assert.rejects(downloadRelease(info,async url=>new Response(url.endsWith('.sha256')?sum:corrupt)),/hash/)
  const traversal=Buffer.from(zip)
  traversal.write('../test',zip.lastIndexOf('renderer.js'))
  assert.throws(()=>unpack(traversal))
  const files=unpack(zip)
  for(const [n,bytes] of files){
    const file=path.join(root,n)
    fs.mkdirSync(path.dirname(file),{recursive:true})
    fs.writeFileSync(file,bytes)
  }
  fs.writeFileSync(path.join(root,'package.json'),JSON.stringify({...pkg,version:previous}))
  const tray=path.join(root,'tray.cs')
  fs.writeFileSync(tray,fs.readFileSync(tray,'utf8').replaceAll(version,previous))
  fs.writeFileSync(path.join(root,'launcher.enabled'),'test')
  verifyPackage(root,previous,version,zip)
  assert.throws(()=>verifyPackage(root,previous,'999.0.0',zip))
  fs.appendFileSync(tray,'// changed launcher')
  assert.throws(()=>verifyPackage(root,previous,version,zip),/manual/)
  fs.writeFileSync(tray,files.get('tray.cs').toString().replaceAll(version,previous))
  console.log('OK: real Windows ZIP, strict GitHub origin, stable tags, digest, traversal and launcher compatibility')

  fs.mkdirSync(logs)
  const file=path.join(logs,'background.jsonl')
  const events=(...types)=>{
    fs.writeFileSync(file,types.map(type=>JSON.stringify({type:'event_msg',payload:{type}})+'\n').join(''))
    fs.utimesSync(file,new Date(clock-65000),new Date(clock-65000))
  }
  events('task_started')
  assert.equal(await sessionsIdle(logs,clock),false)
  events('task_started','task_complete')
  assert.equal(await sessionsIdle(logs,clock),true)
  fs.appendFileSync(file,'{')
  assert.equal(await sessionsIdle(logs,clock),false)
  events('turn_aborted')
  assert.equal(await sessionsIdle(logs,clock),true)

  const store=storeFor(root,previous)
  const active=store.original
  const p={autoCheck:true,autoInstall:false,busy:false}
  const test=createUpdater(store,active,{now:()=>clock})
  await test.poll(p,true);await turn()
  assert.equal(test.state.state,'available')
  const last=calls
  const restored=createUpdater(store,active,{now:()=>clock})
  await restored.poll(p,true);await turn()
  assert.equal(calls,last)
  clock+=43200001
  await restored.poll(p,true);await turn()
  assert.equal(calls,last+1)
  await restored.poll({...p,seq:1,action:'install'},true);await turn()
  assert.equal(restored.state.state,'waiting')
  await restored.poll({...p,seq:2,action:'cancel'},true)
  assert.equal(restored.waiting,false)
  assert.equal(store.active().version,previous)
  const offline=createUpdater(store,active,{check:async()=>{throw Error('offline')}})
  await offline.poll({seq:1,action:'check'},true);await turn()
  assert.equal(offline.state.state,'offline')
  const older=createUpdater(store,{version:'999.0.0'},{download:async()=>assert.fail()})
  await older.poll({seq:1,action:'check',autoInstall:true},true);await turn()
  assert.equal(older.state.state,'current')
  console.log('OK: session activity, cache across restarts, 12h, cancellation, offline, no downgrade')

  Date.now=()=>clock
  for(const mode of ['broken','timeout','success']){
    store.record({})
    const runs=[]
    let state
    const page={sidebar:true,composer:true,id:'same-thread',updates:{...p,autoInstall:true}}
    const run=async expression=>{
      if(expression.endsWith('probe()'))return page
      if(expression.includes('?.version==='))return expression.includes(JSON.stringify(version))
      state=JSON.parse(expression.slice(expression.indexOf('(')+1,-1)).state
    }
    await launch(root,true,async(build,host)=>{
      runs.push(build.version)
      if(runs.length===1){
        await host.sync(page,run,true);await turn()
        events('task_started')
        for(let i=0;i<10;i++){clock+=4000;assert.equal(await host.sync(page,run,true),undefined)}
        events('task_complete')
        page.updates.busy=true
        for(let i=0;i<10;i++){clock+=4000;assert.equal(await host.sync(page,run,true),undefined)}
        page.updates.busy=false
        for(let i=0;i<10;i++){clock+=4000;assert.equal(await host.sync(page,run,false),undefined)}
        assert.equal(state,'waiting')
        for(let i=0;i<16;i++){
          clock+=4000
          const swap=await host.sync(page,async expr=>{
            if(i===8&&expr.endsWith('probe()'))return {...page,updates:{...page.updates,busy:true}}
            return run(expr)
          },true)
          if(swap){assert.ok(i>8);return swap}
        }
        assert.fail('upgrade did not start')
      }
      if(runs.length===2){
        assert.equal(store.active().version,previous)
        const runtime=await import(pathToFileURL(path.join(build.dir,'runtime.mjs')))
        assert.equal(typeof runtime.runDesktop,'function')
        if(mode==='broken')throw Error('simulated mount exception')
        await host.sync(page,run,true)
        assert.equal(store.active().version,previous)
        if(mode==='timeout'){clock+=26000;assert.ok(host.expired());return}
        await host.sync(page,run,true)
      }else{
        assert.equal(runs.length,3)
        await host.sync(page,run,true)
      }
    })
    assert.deepEqual(runs,mode==='success'?[previous,version]:[previous,version,previous])
    assert.equal(store.active().version,mode==='success'?version:previous)
    assert.equal(state,mode==='success'?'current':'rollback')
  }
  fs.appendFileSync(path.join(store.active().dir,'runtime.mjs'),'// corrupt')
  assert.equal(store.active().version,previous)
  console.log('OK: busy sessions and multiple windows defer, two mounts commit, failed load and timeout roll back, tamper falls back')
}finally{
  if(path.dirname(root)===path.resolve(os.tmpdir())&&path.basename(root).startsWith('powertools-release-'))fs.rmSync(root,{recursive:true})
}
