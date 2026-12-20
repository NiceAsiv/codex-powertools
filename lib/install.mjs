// Download implementation from agy-powertools/lib/update-manager.mjs (MIT, see LICENSE-agy).
async function download(url,fetcher,maxSize){
  const value=new URL(url);if(value.protocol!=='https:'||value.hostname!=='github.com'||value.username||value.password)throw Error('更新下载地址无效');
  let lastError;
  for(let attempt=0;attempt<2;attempt++){
    try{
      const response=await fetcher(url,{signal:AbortSignal.timeout(90000),timeoutMs:90000,redirect:'follow'});if(!response.ok)throw Error(`下载安装包失败 (HTTP ${response.status})`);
      if(response.url){const final=new URL(response.url);if(final.protocol!=='https:'||final.hostname!=='github.com'&&!final.hostname.endsWith('.githubusercontent.com'))throw Error('更新下载跳转地址无效');}
      const chunks=[];let size=0;
      for await(const chunk of response.body){size+=chunk.length;if(size>maxSize)throw Error('安装包超过大小限制');chunks.push(Buffer.from(chunk));}
      return Buffer.concat(chunks);
    }catch(error){
      lastError=error;
      if(attempt===0&&!/地址无效|超过大小限制|HTTP 4\d\d/.test(error?.message||'')){await new Promise(r=>setTimeout(r,800));continue;}
      throw error;
    }
  }
  throw lastError;
}
import fs from 'node:fs'
import path from 'node:path'
import {createHash,randomUUID} from 'node:crypto'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {assetName,validTag,checkUpdates,compareVersions,current} from './updates.mjs'

export async function fetchBundle(tag,fetcher=fetch,notify=()=>{}){
 if(!validTag(tag))throw Error('版本号无效')
 const url='https://github.com/citizenll/codex-powertools/releases/download/'+tag+'/'+assetName
 notify('downloading')
 const expected=(await download(url+'.sha256',fetcher,4096)).toString('utf8').trim()
 if(!/^[a-f0-9]{64}$/i.test(expected))throw Error('更新缺少有效校验信息')
 const bytes=await download(url,fetcher,16*1024*1024)
 notify('verifying')
 if(createHash('sha256').update(bytes).digest('hex')!==expected.toLowerCase())throw Error('安装包校验失败')
 return bytes
}
export async function stageBundle(root,tag,bytes){
 if(!validTag(tag))throw Error('版本号无效')
 const stage=tag+'-'+randomUUID()
 const dir=path.join(root,'work','releases',stage)
 fs.mkdirSync(dir,{recursive:true})
 const zip=path.join(dir,'release.zip')
 fs.writeFileSync(zip,bytes,{flag:'wx'})
 const script=`Add-Type -AssemblyName System.IO.Compression.FileSystem
 $ErrorActionPreference='Stop'
 $archive=[IO.Compression.ZipFile]::OpenRead($env:PT_ZIP)
 try{
 $size=0
 foreach($entry in $archive.Entries){
 $name=$entry.FullName.Replace('\\','/')
 if($name -notmatch '^([a-zA-Z0-9_-]+/)*[a-zA-Z0-9_-]+(\\.[a-zA-Z0-9_-]+)*$'){throw 'Invalid path'}
 $size+=$entry.Length
 if($size -gt 67108864){throw 'Size limit'}
 }
 }finally{$archive.Dispose()}
 [IO.Compression.ZipFile]::ExtractToDirectory($env:PT_ZIP,$env:PT_DIR)`
 await promisify(execFile)('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,timeout:60000,env:{...process.env,PT_ZIP:zip,PT_DIR:dir}})
 fs.unlinkSync(zip)
 const pkg=JSON.parse(fs.readFileSync(path.join(dir,'package.json'),'utf8'))
 if(pkg.name!=='codex-powertools'||'v'+pkg.version!==tag)throw Error('安装包版本不符')
 for(const name of ['lib/runtime.mjs','ui/management.js','ui/panel.js','widget.js']){
 const source=fs.readFileSync(path.join(dir,name),'utf8')
 if(!source.length)throw Error('安装包不完整')
 if(name.endsWith('.js'))new Function(source)
 }
 return stage
}
export async function prepare(root,tag,channel,notify,fetcher=fetch){
 const info=await checkUpdates(fetcher,channel)
 if(info.tag!==tag||!info.installable||compareVersions(tag,current)!==1)throw Error('版本已变化或发布包不完整，请重新检查')
 return stageBundle(root,tag,await fetchBundle(tag,fetcher,notify))
}
