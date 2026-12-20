import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {promisify} from 'node:util'
import {execFile} from 'node:child_process'
const run=promisify(execFile)
export function catalog(){
 const location=path.join(process.env.CODEX_HOME||path.join(os.homedir(),'.codex'),'models_cache.json')
 try{return JSON.parse(fs.readFileSync(location,'utf8')).models.filter(m=>m.visibility==='list'&&/^gpt-[0-9.]+-[a-z]+$/.test(m.slug)).map(m=>({model:m.slug,efforts:m.supported_reasoning_levels.map(r=>r.effort)}))}catch{return []}
}
const file=process.env.PT_INSTALL_ROOT?path.join(process.env.PT_INSTALL_ROOT,'work','official-prices.json'):new URL('../work/official-prices.json',import.meta.url)
export function cached(){try{return JSON.parse(fs.readFileSync(file))}catch{return {}}}
export async function refresh(){
 const prices=cached(),miss=[]
 await Promise.all(catalog().map(async({model})=>{
 try{
 const {stdout}=await run(process.platform==='win32'?'curl.exe':'curl',['-fsSL','--max-time','12','--proto','=https','https://developers.openai.com/api/docs/models/'+model+'.md'],{windowsHide:true})
 const text=stdout.split('### Text tokens')[1].split('\n##')[0]
 const values=Object.fromEntries([...text.matchAll(/^\| (Input|Cached input|Cache writes|Output) \| \$([\d.]+) \| 1M tokens \|/gm)].map(m=>[m[1],+m[2]]))
 const row=[values.Input,values['Cached input'],values.Output,values['Cache writes']??(/1\.25x/.test(stdout)?values.Input*1.25:null)]
 if(!row.every(x=>x>0&&Number.isFinite(x)))throw Error()
 prices[model]=row
 }catch{miss.push(model)}
 }))
 fs.mkdirSync(typeof file==='string'?path.dirname(file):new URL('../work/',import.meta.url),{recursive:true})
 fs.writeFileSync(file,JSON.stringify(prices))
 return miss
}
