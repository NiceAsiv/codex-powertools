// SemVer from agy-powertools (MIT), see LICENSE-agy.
function parseVersion(value) {
  if (typeof value !== 'string') return null;
  const match = /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/.exec(value);
  if (match?.[4]?.split('.').some(id => /^0\d+$/.test(id))) return null;
  return match;
}

function compareNumeric(a, b) {
  if (a.length !== b.length) return a.length > b.length ? 1 : -1;
  return a === b ? 0 : (a > b ? 1 : -1);
}

export function compareVersions(a,b){
  const x=parseVersion(a),y=parseVersion(b);if(!x||!y)return null;
  for(let i=1;i<=3;i++){const order=compareNumeric(x[i],y[i]);if(order)return order;}
  if(!x[4]&&!y[4])return 0;if(!x[4])return 1;if(!y[4])return -1;
  const left=x[4].split('.'),right=y[4].split('.');
  for(let i=0;i<Math.max(left.length,right.length);i++){
    if(left[i]===undefined)return -1;if(right[i]===undefined)return 1;if(left[i]===right[i])continue;
    const ln=/^\d+$/.test(left[i]),rn=/^\d+$/.test(right[i]);
    if(ln&&rn)return compareNumeric(left[i],right[i]);
    if(ln!==rn)return ln?-1:1;return left[i]>right[i]?1:-1;
  }
  return 0;
}

import {readFileSync} from 'node:fs'
export const current=JSON.parse(readFileSync(new URL('../package.json',import.meta.url))).version
export async function checkUpdates(fetcher=fetch,channel="stable"){
 try{
 const beta=channel==='beta'
 const response=await fetcher('https://api.github.com/repos/citizenll/codex-powertools/releases'+(beta?'?per_page=30':'/latest'),{signal:AbortSignal.timeout(12000),headers:{'Cache-Control':'no-cache',Accept:'application/vnd.github+json','User-Agent':'codex-powertools'}})
 if(!response.ok)throw Error()
 const payload=await response.json()
 const release=beta?payload.filter(r=>!r.draft&&validTag(r.tag_name)).sort((a,b)=>compareVersions(b.tag_name,a.tag_name))[0]:payload
 const {tag_name:tag,body}=release
 if(!validTag(tag)||(!beta&&tag.includes('-'))||compareVersions(tag,current)==null)throw Error()
 const order=compareVersions(tag,current)
 return {tag,channel,installable:release.assets?.some(a=>a.name===assetName)&&release.assets.some(a=>a.name===assetName+'.sha256'),newer:order>0,status:order>0?'available':order===0?'current':'ahead',notes:String(body||'').slice(0,16000)}
 }catch{return {error:'暂时无法获取发布信息，可在 GitHub 查看版本。'}}
}

export function isSameMajorVersion(current, next) {
  const parseMajor = v => String(v || '').trim().match(/^v?(0|[1-9]\d*)\.\d+\.\d+/)?.[1] ?? null;
  const a = parseMajor(current), b = parseMajor(next);
  return a !== null && b !== null && a === b;
}
export const assetName='codex-powertools-windows.zip'
export const validTag=tag=>typeof tag==='string'&&tag.length<64&&/^v\d+\.\d+\.\d+(?:-(?:beta|rc|alpha)\.\d+)?$/.test(tag)&&compareVersions(tag,tag)===0
