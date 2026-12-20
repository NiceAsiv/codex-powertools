import fs from 'node:fs'
import {parse} from 'acorn'
import {analyze} from 'eslint-scope'
const src=fs.readFileSync('../agy-powertools/lib/native-panels.js','utf8')
const ast=parse(src,{ecmaVersion:'latest',ranges:true,locations:true})
const scope=analyze(ast,{ecmaVersion:2024}).scopes.find(s=>s.block.id?.name==='createPanels'&&s.type==='function')
const body=scope.block.body.body,defs=new Map(),used=new Set(),external=new Set()
for(const v of scope.variables)if(v.defs.length)defs.set(v.name,v.defs[0].node)
const skip=new Set('R h D t env kT lT mT nT dq text useMemo useData'.split(' '))
function add(name){
 if(skip.has(name))return
 const node=defs.get(name)
 if(!node){external.add(name);return}
 if(used.has(node))return
 used.add(node)
 
 for(const ref of refs)if(ref.identifier.start>=node.start&&ref.identifier.end<=node.end&&(!ref.resolved||ref.resolved.scope===scope))add(ref.identifier.name)
}
function list(s){return [...s.references,...s.childScopes.flatMap(list)]}
const refs=list(scope)
for(const n of ['Refresh','EventTable','Overview','Pricing','QuotaBurnCard','PlanMiniBadge','AccountSwitcher','Quotas'])add(n)
const css=body.find(x=>x.expression?.left?.property?.name==='textContent'&&x.expression.right.type==='TemplateLiteral').expression.right
console.log(css.loc.start.line,css.loc.end.line,css.expressions.length)
fs.writeFileSync('ui/agy.css',css.quasis.map(x=>x.value.cooked).join(''))
const ordered=[...used].sort((a,b)=>a.start-b.start)
console.log(ordered.map(x=>x.id?.name).join(' '),[...external].join(' '))
fs.writeFileSync('ui/original.inc','// MIT WhiteBr1ck and contributors, see lib/LICENSE-agy\n'+ordered.map(n=>(n.type==='VariableDeclarator'?body.find(x=>x.declarations?.includes(n)).kind+' ':'')+src.slice(n.start,n.end)+';').join('\n'))



const native=fs.readFileSync('../agy-powertools/lib/native-ui.js','utf8')
const start=native.indexOf('function installThemeTooltips(')
const end=native.indexOf('installThemeTooltips(document, signalController.signal)',start)
if(start<0||end<0)throw Error('Upstream tooltip source changed')
fs.writeFileSync('ui/tooltip.js','// MIT WhiteBr1ck and contributors. See lib/LICENSE-agy.\nexport function mountTips(root,signal){\nconst options={language:"zh-CN"},shouldPromoteOverviewTitles=()=>false;let prunePromotedNativeTitles,restorePromotedNativeTitles,refreshActiveNativeTip;\n'+native.slice(start,end).replace("const TIP_ID =", "let point;doc.addEventListener('pointerover',e=>{point=[e.clientX,e.clientY]}, {signal,capture:true});const TIP_ID =").replace("Boolean(target.matches(':hover'))","Boolean(target.matches(':hover') || (point && target.contains(root.elementFromPoint(...point))))")+'\ninstallThemeTooltips({body:root,documentElement:root.host,createElement:tag=>document.createElement(tag),querySelectorAll:root.querySelectorAll.bind(root),addEventListener:root.addEventListener.bind(root),removeEventListener:root.removeEventListener.bind(root),get hidden(){return document.hidden}},signal)\n}')
fs.writeFileSync('ui/tooltip.css',native.split(/\r?\n/).filter(l=>/^ +(?:\.pt-tip-pop|\.dark \.pt-tip-pop|@media.*\{\.pt-tip-pop)/.test(l)).join('\n'))


const settingsSrc=src.slice(src.indexOf('function Settings(){'),src.indexOf('function Page(){'))
const nav=settingsSrc.slice(settingsSrc.indexOf("const navBar=h("),settingsSrc.indexOf('const aboutSearchTerms='))
const shell=settingsSrc.slice(settingsSrc.indexOf("return h('div',{className:'pt-stack pt-settings'}"),settingsSrc.indexOf("h(About)),"))
if(!nav||!shell)throw Error('Settings layout changed')
fs.writeFileSync('ui/settings-layout.inc',nav+'\n'+shell+'null));')
