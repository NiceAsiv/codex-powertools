import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {randomUUID} from 'node:crypto'
import {Script} from 'node:vm'
import {checkRelease,downloadRelease,verifyPackage,valid,compare,digest,runtimeFiles} from './release.mjs'

const interval=12*3600000, quiet=30000
const sessions=path.resolve(process.env.CODEX_HOME||path.join(os.homedir(),'.codex'),'sessions')

// Only called with a verified, pending build. Short-circuit on recent writes,
// in-flight turns, partial records and unreadable logs. No message is retained.
export async function sessionsIdle(root=sessions,now=Date.now()){
  const pending=[root]
  const started=Date.now()
  try{
    while(pending.length){
      const dir=pending.pop()
      if((await fs.promises.lstat(dir)).isSymbolicLink())return false
      for(const entry of await fs.promises.readdir(dir,{withFileTypes:true})){
        if(entry.isSymbolicLink()||Date.now()-started>3500)return false
        const file=path.join(dir,entry.name)
        if(entry.isDirectory()){pending.push(file);continue}
        if(!entry.isFile()||!entry.name.endsWith('.jsonl'))continue
        const {mtimeMs,size}=await fs.promises.stat(file)
        if(now-mtimeMs<quiet)return false
        if(now-mtimeMs>86400000||!size)continue
        const handle=await fs.promises.open(file,'r')
        try{
          const buf=Buffer.alloc(Math.min(size,256*1024))
          const {bytesRead}=await handle.read(buf,0,buf.length,size-buf.length)
          if(bytesRead!==buf.length||buf.at(-1)!==10)return false
          const lines=buf.toString('utf8').split('\n')
          if(size>buf.length)lines.shift()
          let closed=false
          for(let i=lines.length-1;i>=0;i--){
            const line=lines[i]
            if(!line.trim())continue
            const e=JSON.parse(line)
            if(e.type!=='event_msg')continue
            if(['task_started','turn_started','user_message'].includes(e.payload?.type))return false
            if(['task_complete','task_completed','turn_aborted','turn_completed','turn_failed'].includes(e.payload?.type)){closed=true;break}
          }
          if(!closed&&size>buf.length)return false
        }finally{await handle.close()}
      }
    }
    return true
  }catch{return false}
}

function directory(dir){
  fs.mkdirSync(dir,{recursive:true})
  const info=fs.lstatSync(dir)
  if(info.isSymbolicLink()||!info.isDirectory())throw Error('path')
}
function atomic(file,contents){
  const tmp=file+'.'+randomUUID()+'.tmp'
  fs.writeFileSync(tmp,contents,{flag:'wx'})
  try{fs.renameSync(tmp,file)}finally{try{fs.unlinkSync(tmp)}catch{}}
}
const fingerprint=get=>digest(runtimeFiles.map(name=>name+' '+digest(get(name))).join('\n'))

// This pointer is the only commit point. Its three lines are also read by the
// tray menu. A full installer updating the base invalidates the old pointer.
export function storeFor(root,base){
  const cache=path.join(root,'cache')
  const marker=path.join(cache,'release.txt'),log=path.join(cache,'release-check.json')
  const original={version:base,dir:root}
  const local=id=>path.join(cache,'hot-'+id)
  function inspect(version,id){
    if(!valid(version)||compare(version,base)<=0||version.split('.')[0]!==base.split('.')[0]||
        !/^[a-f0-9]{64}$/.test(id))throw Error('version')
    const dir=local(id)
    for(const sub of [cache,dir,path.join(dir,'backend')]){
      if(fs.lstatSync(sub).isSymbolicLink())throw Error('path')
    }
    const actual=fingerprint(name=>{
      const p=path.join(dir,name),s=fs.lstatSync(p)
      if(!s.isFile()||s.size>10485760)throw Error('invalid')
      return fs.readFileSync(p)
    })
    if(actual!==id||JSON.parse(fs.readFileSync(path.join(dir,'package.json'))).version!==version)throw Error('hash')
    return {version,dir,id}
  }
  function remove(item){
    if(!item?.id||item.dir!==local(item.id))return
    try{
      // Never recursively delete a path supplied by a cache or a package.
      for(const p of [cache,item.dir,path.join(item.dir,'backend')])if(fs.lstatSync(p).isSymbolicLink())return
      for(const name of runtimeFiles)fs.unlinkSync(path.join(item.dir,name))
      fs.rmdirSync(path.join(item.dir,'backend'))
      fs.rmdirSync(item.dir)
    }catch{}
  }
  return {
    original,remove,
    active(){
      try{
        if(fs.lstatSync(cache).isSymbolicLink())return original
        const [installed,next,id]=fs.readFileSync(marker,'utf8').trim().split('\n')
        if(installed!=='v'+base||next[0]!=='v')return original
        return inspect(next.slice(1),id)
      }catch{return original}
    },
    record(info){directory(cache);atomic(log,JSON.stringify(info))},
    previous(){
      try{
        if(fs.lstatSync(cache).isSymbolicLink())return {}
        return JSON.parse(fs.readFileSync(log,'utf8'))||{}
      }catch{return {}}
    },
    stage(version,bytes){
      const files=verifyPackage(root,base,version,bytes)
      new Script(files.get('renderer.js').toString('utf8'))
      JSON.parse(files.get('fonts.json'))
      const id=fingerprint(name=>files.get(name)),dir=local(id)
      directory(cache)
      if(!fs.existsSync(dir)){
        const tmp=path.join(cache,'hot-'+randomUUID())
        fs.mkdirSync(tmp)
        fs.mkdirSync(path.join(tmp,'backend'))
        for(const name of runtimeFiles)fs.writeFileSync(path.join(tmp,name),files.get(name),{flag:'wx'})
        fs.renameSync(tmp,dir)
      }
      return inspect(version,id)
    },
    commit(build){
      inspect(build.version,build.id)
      atomic(marker,['v'+base,'v'+build.version,build.id].join('\n'))
    },
    revert(){if(!fs.lstatSync(cache).isSymbolicLink())fs.unlinkSync(marker)}
  }
}

export function createUpdater(store,current,{check=checkRelease,download=downloadRelease,idle=sessionsIdle,now=Date.now,trace=()=>{}}={}){
  const cached=store.previous()
  let checked=Number.isSafeInteger(cached.checked)&&cached.checked<=now()?cached.checked:0
  let latest=valid(cached.latest)?cached.latest:null
  let rateLimitUntil=Number.isSafeInteger(cached.rateLimitUntil)?cached.rateLimitUntil:0
  let blocked=valid(cached.blocked)?cached.blocked:null
  let automatic=false,request,received=0,job,pending,since=0,nextScan=0,lastTick=0
  const status=()=>!latest?'idle':compare(latest,current.version)<=0?'current':
    latest===blocked?(cached.manual?'manual':'rollback'):'available'
  let state=status(),due=checked?checked+interval:0
  const record=()=>{try{store.record({checked,latest,blocked,manual:!!cached.manual,rateLimitUntil})}catch{}}
  function change(s){
    if(state===s)return
    state=s
    trace('event=update state='+state+(latest?' latest='+latest:''))
  }
  function cancel(){
    job?.abort()
    due=now()+interval
    job=null
    store.remove(pending)
    pending=null
    since=0
    automatic=false
    change('cancelled')
  }
  async function start(kind){
    if(job||pending)return
    const requested=latest
    const controller=job=new AbortController()
    automatic=kind==='auto'||kind==='resume'
    const active=()=>job===controller
    try{
      if(!['install','resume'].includes(kind)||!request||now()-checked>300000){
        change('checking')
        const info=await check(fetch,now()<rateLimitUntil)
        if(!active())return
        if(info.viaPage&&now()>=rateLimitUntil)rateLimitUntil=now()+3600000
        trace('event=update source='+(info.viaPage?'github-release-page':'github-api'))
        request=info
        checked=now();due=checked+interval
        latest=info.version
        if(blocked!==latest){blocked=null;cached.manual=false}
        record()
        change(status())
      }
      if(compare(latest,current.version)<=0)return
      if(latest.split('.')[0]!==current.version.split('.')[0])throw Error('manual')
      if(kind==='check'||kind==='install'&&requested!==latest||blocked===latest&&kind!=='install')return
      change('downloading')
      const bytes=await download(request,fetch,AbortSignal.any([controller.signal,AbortSignal.timeout(60000)]))
      if(!active())return
      pending=store.stage(latest,bytes)
      since=nextScan=0
      change('waiting')
    }catch(e){
      if(!active())return
      due=now()+interval
      if(e.message==='manual'){
        blocked=latest;cached.manual=true;record();change('manual')
      }else if(state==='checking'){
        change(e.message==='limited'?'limited':['assets','metadata'].includes(e.message)?'incomplete':'offline')
      }else change(e.message==='network'||e.name==='TimeoutError'?'downloadError':'invalid')
    }finally{if(active())job=null}
  }
  function failed(version){
    blocked=latest=version;pending=null;cached.manual=false;due=now()+interval;record()
    change('rollback')
  }
  return {
    failed,
    get state(){return {state,checked,latest,received}},
    get waiting(){return !!pending},
    // The renderer only supplies preferences and a one-shot UI command.
    // Never accept a requested version, release URL or filename from it.
    async poll(p,ready){
      if(!p)return
      const time=now()
      if(time-lastTick>6000)since=0
      lastTick=time
      const auto=p.autoInstall===true
      if((job||pending)&&automatic&&!auto)cancel()
      if(Number.isSafeInteger(p.seq)&&p.seq>0&&p.seq!==received){
        received=p.seq
        if(p.action==='cancel')cancel()
        else if(p.action==='check')void start('check')
        else if(p.action==='install'&&latest&&compare(latest,current.version)>0)void start('install')
      }else if(!job&&!pending&&p.autoCheck===true&&time>=due){
        void start(auto?'auto':'check')
      }else if(auto&&(p.autoCheck||request)&&state==='available'&&latest!==blocked&&!pending&&!job){
        void start('resume')
      }
      if(!pending||!ready||p.busy!==false){since=0;return}
      if(!since)since=time
      if(time-since<quiet||time<nextScan)return
      nextScan=time+8000
      if(!await idle())return
      return pending
    }
  }
}

// Switching happens entirely within the existing helper. A provisional build
// must mount twice before the next startup is allowed to select it.
export async function launch(root,managed,execute){
  const base=JSON.parse(fs.readFileSync(path.join(root,'package.json'))).version
  const store=storeFor(root,base)
  const generation=managed?fs.readFileSync(path.join(root,'launcher.enabled'),'utf8'):null
  function enabled(){
    try{return !managed||fs.readFileSync(path.join(root,'launcher.enabled'),'utf8')===generation}catch{return false}
  }

  let current=managed?store.active():store.original
  let candidate,failed
  while(enabled()){
    const build=candidate||current
    let testing=!!candidate,confirmed=0
    const deadline=Date.now()+25000
    let trace=()=>{}
    const updater=managed?createUpdater(store,build,{trace:m=>trace(m)}):null
    if(failed)updater.failed(failed)
    const host={
      root,generation,
      log(fn){trace=fn},
      expired:()=>testing&&Date.now()>deadline,
      async sync(page,run,single){
        if(!updater)return
        const mounted=page?.sidebar||page?.composer
        if(testing){
          const healthy=mounted&&page.updates&&await run(`globalThis.__codexPowerTools?.version===${JSON.stringify(build.version)}&&typeof globalThis.__codexPowerTools.updates==="function"`)
          confirmed=healthy===true?confirmed+1:0
          if(confirmed<2||!enabled())return
          try{store.commit(build)}catch{return 'failed'}
          trace('event=update state=installed version='+build.version)
          store.remove(current)
          current=build;candidate=null;testing=false
        }
        const p=page.updates
        if(!p)return
        const next=await updater.poll(p,single&&mounted&&!page.paused)
        const state=JSON.stringify(updater.state)
        if(p.seen!==state)await run(`globalThis.__codexPowerTools.updates(${state})`)
        if(!next||!enabled())return
        // Re-probe after the disk scan. Typing, navigation, opening a panel or
        // changing the preference while we were waiting must postpone the swap.
        const fresh=await run('globalThis.__codexPowerTools.probe()')
        const u=fresh?.updates
        if(!u||u.busy!==false||u.seq!==p.seq||u.autoInstall!==p.autoInstall||fresh.paused||
            fresh.id!==page.id||!enabled())return
        return next
      }
    }
    let result
    try{
      result=await execute(build,host)
    }catch(error){
      if(!testing&&!current.id)throw error
      result='failed'
    }
    if(!enabled())break
    if(testing||result==='failed'){
      failed=build.version
      trace('event=update state=rollback version='+failed)
      if(!testing){
        store.revert()
        current=store.original
      }
      store.remove(build)
      candidate=null
      continue
    }
    if(!result)break
    candidate=result;failed=null
  }
}
