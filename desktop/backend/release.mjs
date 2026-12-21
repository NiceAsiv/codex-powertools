// The desktop edition only consumes stable builds published by this fork.
// Never pass a URL, asset name, path or program from the renderer to the OS.
import {createHash} from 'node:crypto'
import {crc32,inflateRawSync} from 'node:zlib'
import fs from 'node:fs'
import path from 'node:path'

const repo='NiceAsiv/codex-powertools'
const latest='https://api.github.com/repos/'+repo+'/releases/latest'
const web='https://github.com/'+repo+'/releases/'
const stable=/^(?:0|[1-9]\d{0,5})(?:\.(?:0|[1-9]\d{0,5})){2}$/
export const valid=v=>typeof v==='string'&&stable.test(v)
export function compare(a,b){
  if(!valid(a)||!valid(b))throw Error('version')
  const parts=b.split('.')
  return a.split('.').map((x,i)=>Number(x)-Number(parts[i])).find(Boolean)||0
}
export function digest(data){return createHash('sha256').update(data).digest('hex')}
const MB=1024*1024
const assert=(ok,why='invalid')=>{if(!ok)throw Error(why)}
async function readURL(url,limit,fetcher,signal,asset=false){
  for(let hop=0;hop<4;hop++){
    const response=await fetcher(url,{redirect:'manual',credentials:'omit',signal,
      headers:{Accept:asset?'application/octet-stream':url===latest?'application/vnd.github+json':'text/html','User-Agent':'Codex-PowerTools-updater'}})
      .catch(()=>{throw Error('network')})
    if(url===latest&&[403,429].includes(response.status)){
      await response.body?.cancel()
      throw Error('limited')
    }
    if(asset&&[301,302,303,307,308].includes(response.status)){
      await response.body?.cancel()
      const target=new URL(response.headers.get('location'),url)
      assert(target.protocol==='https:'&&!target.username&&!target.password&&!target.port&&
        ['release-assets.githubusercontent.com','objects.githubusercontent.com','github.com'].includes(target.hostname),'redirect')
      url=target.href
      continue
    }
    assert(response.status===200&&Number(response.headers.get('content-length'))<=limit,'network')
    const parts=[]
    let length=0
    for await(const chunk of response.body){
      length+=chunk.length
      assert(length<=limit,'size')
      parts.push(chunk)
    }
    return Buffer.concat(parts)
  }
  throw Error('redirect')
}
// Anonymous API quotas are shared by users behind one public IP. The public
// "latest" redirect and GitHub-generated asset list expose the same digests.
// Don't scrape release notes or accept a link/hash from a description.
async function checkPage(fetcher,signal){
  const r=await fetcher(web+'latest',{redirect:'manual',credentials:'omit',signal,headers:{Accept:'text/html'}})
  await r.body?.cancel()
  const location=r.headers.get('location')||''
  const prefix=web+'tag/v',version=location.slice(prefix.length)
  assert([301,302,303,307,308].includes(r.status)&&location.startsWith(prefix)&&valid(version),'limited')
  const tag='v'+version,name='Codex-PowerTools-'+tag+'-Windows.zip'
  const page=await readURL(web+'expanded_assets/'+tag,512*1024,fetcher,signal)
  const rows=page.toString('utf8').match(/<li\b[^>]*>[\s\S]*?<\/li>/gi)||[]
  const asset=(file,limit)=>{
    const url=web+'download/'+tag+'/'+file
    const matches=rows.filter(row=>row.includes('href="'+new URL(url).pathname+'"'))
    assert(matches.length===1,'assets')
    const hashes=[...matches[0].matchAll(/>sha256:([0-9a-f]{64})<\/span>/g)]
    assert(hashes.length===1,'assets')
    return {url,limit,hash:hashes[0][1]}
  }
  return {version,name,zip:asset(name,12*MB),checksum:asset(name+'.sha256',512),viaPage:true}
}
export async function checkRelease(fetcher=fetch,viaPage=false){
  const signal=AbortSignal.timeout(15000)
  if(viaPage)return checkPage(fetcher,signal)
  let json
  try{json=JSON.parse(await readURL(latest,512*1024,fetcher,signal))}
  catch(e){
    if(e.message==='limited')return checkPage(fetcher,signal)
    throw e
  }
  const tag=json.tag_name
  assert(json.draft===false&&json.prerelease===false&&typeof tag==='string'&&tag[0]==='v'&&valid(tag.slice(1)),'metadata')
  const name='Codex-PowerTools-'+tag+'-Windows.zip'
  const asset=(file,limit)=>{
    const matches=json.assets.filter(a=>a.name===file)
    const a=matches[0]
    const url='https://github.com/'+repo+'/releases/download/'+tag+'/'+file
    assert(matches.length===1&&a.state==='uploaded'&&a.browser_download_url===url&&
      Number.isSafeInteger(a.size)&&a.size>0&&a.size<=limit&&/^sha256:[a-f0-9]{64}$/.test(a.digest),'assets')
    return {url,size:a.size,hash:a.digest.slice(7)}
  }
  return {version:tag.slice(1),name,zip:asset(name,12*MB),checksum:asset(name+'.sha256',512)}
}
export async function downloadRelease(release,fetcher=fetch,signal=AbortSignal.timeout(60000)){
  const get=async a=>{
    const bytes=await readURL(a.url,a.size??a.limit,fetcher,signal,true)
    assert((!a.size||bytes.length===a.size)&&digest(bytes)===a.hash,'hash')
    return bytes
  }
  const sum=(await get(release.checksum)).toString('utf8').trim()
  assert(sum===release.zip.hash+'  '+release.name,'hash')
  return get(release.zip)
}

// Fixed layout produced by scripts/package.ps1. Only the JS runtime and its
// data are staged. A different loader, supervisor or archive layout needs a
// normal installation. No installer or program inside the ZIP is launched.
const fixed=['main.mjs','backend/updates.mjs','backend/release.mjs','native-common.ps1','start.ps1',
  'activation.cs','supervisor.cs','tray.cs','tray-build.ps1','tray-inter.ttf','uninstall.cmd','uninstall.ps1']
export const runtimeFiles=['runtime.mjs','renderer.js','fonts.json','package.json',
  ...['analytics','classify','context','detection','dubias','lmfpd','main','pricing','session-lines','targets','tokenizer'].map(n=>'backend/'+n+'.mjs')]
const allowed=new Set([...fixed,...runtimeFiles,'LICENSE','README.md','tray.ico','install.cmd','install.ps1',
  ...['agy','codex-powertools','inter','lmfpd','noto','phosphor','tokenizer'].map(n=>'licenses/LICENSE-'+n)])

// Read only the regular, non-Zip64, single-disk entries our packager writes.
// No names from the archive are ever used as extraction paths.
export function unpack(zip){
  const u16=i=>zip.readUInt16LE(i),u32=i=>zip.readUInt32LE(i)
  const end=zip.length-22
  assert(end>0&&zip.length<=12*MB&&u32(end)===0x06054b50&&!u32(end+4)&&!u16(end+20))
  const count=u16(end+10),dir=u32(end+16)
  assert(u16(end+8)===count&&dir+u32(end+12)===end&&count<=100)
  const files=new Map()
  let pos=dir,total=0
  for(let i=0;i<count;i++){
    assert(u32(pos)===0x02014b50)
    const local=u32(pos+42),method=u16(pos+10),flags=u16(pos+8),bytes=u32(pos+20),len=u32(pos+24)
    const name=zip.subarray(pos+46,pos+46+u16(pos+28)).toString('utf8')
    assert(/^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)?(?:\.[a-z0-9]+)?$/.test(name)&&!files.has(name))
    assert(allowed.has(name),'manual')
    const kind=(u32(pos+38)>>>16)&0xf000
    assert((!kind||kind===0x8000)&&!(flags&~0x80e)&&!u16(pos+34)&&(method===0||method===8))
    assert(u32(local)===0x04034b50&&u16(local+6)===flags&&u16(local+8)===method)
    const at=local+30+u16(local+26)
    assert(name===zip.subarray(local+30,at).toString('utf8'))
    const start=at+u16(local+28)
    total+=len
    assert(start+bytes<=dir&&len<=10*MB&&total<=32*MB)
    const raw=zip.subarray(start,start+bytes)
    const data=method===8?inflateRawSync(raw,{maxOutputLength:len||1}):raw
    assert(data.length===len&&crc32(data)===u32(pos+16))
    files.set(name,data)
    pos+=46+u16(pos+28)+u16(pos+30)+u16(pos+32)
  }
  assert(pos===end&&files.size===allowed.size,'manual')
  return files
}
const normalized=(name,buf,version)=>{
  if(name.endsWith('.ttf'))return buf
  let s=buf.toString('utf8').replaceAll('\r\n','\n')
  if(name==='tray.cs')s=s.replace('event=start version='+version+' mode=', 'event=start version=# mode=')
    .replace('string version = "v'+version+'";','string version = "#";')
  return s
}
export function verifyPackage(root,base,version,zip){
  const files=unpack(zip)
  const pkg=JSON.parse(files.get('package.json'))
  assert(pkg.name==='codex-powertools'&&pkg.variant==='desktop'&&pkg.type==='module'&&pkg.version===version)
  assert(pkg.hotUpdate===1&&base.split('.')[0]===version.split('.')[0],'manual')
  for(const name of fixed){
    const a=normalized(name,fs.readFileSync(path.join(root,name)),base)
    const b=normalized(name,files.get(name),version)
    assert(Buffer.isBuffer(a)?a.equals(b):a===b,'manual')
  }
  assert(files.get('renderer.js').includes("version:'"+version+"',uiRevision:")&&
    files.get('runtime.mjs').includes('.version==="'+version+'"'))
  return files
}
