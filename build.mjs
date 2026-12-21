import {build} from 'esbuild'
import fs from 'node:fs'
let orig=fs.readFileSync('ui/original.inc','utf8')
.replace("h('span',{className:'pt-error-text'},r.model||t('未知模型')),","$&r.fast&&h('span',{className:'pt-routing-tag','data-routing':'switched','data-pt-tip':'Fast · Priority',style:{gap:2}},icon('bolt',12,{'aria-hidden':true}),'Fast'),")
.replace("compact&&r.durationMs!=null","r.durationMs!=null")
.replace("info.window==='weekly'?text('周','7d'):'5H'","info.window==='weekly'?text('周','7d'):'额度'")

.replace("next!==opts.overviewRange","true")
.replace("items:overviewRangeItems(true)","items:overviewRangeItems(false).filter(([id])=>!['all','weeklyQuota'].includes(id))")
.replace("const helpers=()=>globalThis.__agyAccounts||null","const helpers=()=>accountHelpers")
.replaceAll("setAddOpen(true);","env.openProfile();")
.replaceAll("text('添加账号','Add account')","'Codex 账户菜单'")
.replaceAll("text('5H + 周','5H + 7d')","'Codex'")
.replaceAll("text('账号管理与切换","text('账号管理与切换")
.replaceAll("'xhigh','max','persistent'","'xhigh','max','ultra','persistent'").replace("persistent:'Persistent'","ultra:'Ultra',persistent:'Persistent'")
.replace("function shortPlanLabel(plan){","function shortPlanLabel(plan){if(planOf({id:plan.id}))return plan.label;")
.replace("plan.family==='ultra'?'auto_awesome':'verified'","plan.family==='pro'?'star_shine':'verified'")
.replace(/const tierItems=\[[\s\S]*?\];\s*const normalizedQuery=/, "const tierItems=[['all','全部 '+accounts.length],...Array.from(new Set(accountIndex.map(a=>a.style))).map(k=>[k,shortPlanLabel(planInfoOf(accounts[accountIndex.findIndex(a=>a.style===k)]?.tier))+' '+accountIndex.filter(a=>a.style===k).length])];const normalizedQuery=")
.replace("tierFilter==='ultra20'||tierFilter==='ultra5'?style===tierFilter:tier===tierFilter","style===tierFilter")
.replaceAll('流式生成速度：','请求间隔估算速度：')
// Reuse the upstream active row and trigger inside native Radix controls.
const rowStart=orig.indexOf("displayList.length>0&&h('div',{className:'pt-acct-pop-list'}")
const rowEnd=orig.indexOf(",\n        h('div',{className:'pt-acct-pop-foot'}",rowStart)
if(rowStart<0||rowEnd<0)throw Error('Upstream account row changed')
orig=orig.replace("const listContent=h('div',{className:'pt-acct-popover'},", "if(env.nativeCard)return "+orig.slice(rowStart,rowEnd)+";\n      const listContent=h('div',{className:'pt-acct-popover'},")

.replace(/(const triggerButton=h\('button',\{type:'button',className:'pt-acct-trigger'[\s\S]*?)(return h\(R.Fragment,null,)/,"$1if(env.nativeTrigger)return triggerButton;\n      $2")
orig=orig.replace("icon(mismatch?'person':'check_circle',16,{style:{color:'var(--primary)'}})", "env.nativeCard?h('slot',{name:'native-chevron'},icon('chevron_right',16)):icon(mismatch?'person':'check_circle',16,{style:{color:'var(--primary)'}})")
const originalCss=fs.readFileSync('ui/agy.css','utf8')
const badges=[...originalCss.matchAll(/\.pt-(?:acct-plan-mini|plan-badge)\[data-plan[^\]]*ultra[^\]]*\][^{}]*\{[^{}]*\}/g)].map(m=>m[0].replaceAll('ultra20','pro500').replaceAll('ultra5','pro200').replaceAll('ultra','pro')).join('\n')
fs.writeFileSync('ui/plan-base.css',badges)

const context=fs.readFileSync('ui/context.jsx','utf8').replace('// ROWS',()=>fs.readFileSync('ui/context-rows.inc','utf8'))
const extra=fs.readFileSync('ui/extras.jsx','utf8').replace('// NAV',()=>fs.readFileSync('ui/settings-layout.inc','utf8'))
const source=fs.readFileSync('ui/bridge.jsx','utf8').replace('// CONTEXT',()=>context).replace('// SETTINGS',()=>extra).replace('// ACCOUNT',()=>fs.readFileSync('ui/account.jsx','utf8').replace('import * as helpers','import * as accountHelpers')).replace('// ORIGINAL',()=>orig)
await build({stdin:{contents:source,resolveDir:'ui',loader:'jsx'},bundle:true,minify:true,loader:{'.md':'text','.css':'text','.woff2':'binary'},outfile:'ui/management.js',define:{'process.env.NODE_ENV':'"production"'},legalComments:'inline'})



// Ship the local vocabulary with the release. No tokenizer service or npm install at runtime.
await build({stdin:{contents:"export {countTokens,setMergeCacheSize} from 'gpt-tokenizer/encoding/o200k_base'",resolveDir:process.cwd()},platform:'node',format:'esm',bundle:true,minify:true,outfile:'lib/tokenizer.mjs',legalComments:'inline'})
fs.copyFileSync('node_modules/gpt-tokenizer/LICENSE','lib/LICENSE-tokenizer')

fs.copyFileSync('node_modules/lmfpd-sdk/index.js','lib/lmfpd.mjs')
fs.copyFileSync('node_modules/lmfpd-sdk/LICENSE','lib/LICENSE-lmfpd')
