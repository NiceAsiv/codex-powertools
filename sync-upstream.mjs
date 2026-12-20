import fs from 'node:fs'
const read=f=>fs.readFileSync('../agy-powertools/lib/'+f,'utf8')
const license='// MIT WhiteBr1ck and contributors. See LICENSE-agy.\n'
const p=read('pricing.mjs')
fs.writeFileSync('lib/pricing.mjs',license+p.slice(p.indexOf('export function modelKey'),p.indexOf('export function estimateCacheSavingsUsd')))
const q=read('quota.mjs')
// Run the original algorithm with an ephemeral store. No access to AGY account files.
const head=`import {codexCost as estimateCost} from './cost.mjs'
const join=(...parts)=>parts.join('/')
const readFileSync=()=> '[]',atomicWriteJson=()=>{},readAccountFile=()=>({accounts:[]})
`
fs.writeFileSync('lib/quota.mjs',license+head+q.slice(q.indexOf('export { weeklyPaceSummary')).replace("const combined =","if(bucketId.startsWith('codex-'))return 'codex';\n  const combined =").replace("if (requestQuotaPoolKey(request.model, hasArgonPool) !== poolKey)","if (poolKey!=='codex' && requestQuotaPoolKey(request.model, hasArgonPool) !== poolKey)"))
const icons={}
for(const f of fs.readdirSync('ui/icons'))icons[f.slice(0,-4)]=fs.readFileSync('ui/icons/'+f,'utf8').match(/<path d="([^"]+)"/)[1]
fs.writeFileSync('ui/icons.json',JSON.stringify(icons))
