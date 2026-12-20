import {chromium} from 'playwright-core'
const b=await chromium.launch({channel:'msedge'})
try{
const p=await b.newPage({viewport:{width:1120,height:760}})
p.on('pageerror',e=>console.log(e.message,e.stack?.slice(0,200)))
await p.setContent('<div id="app" style="height:740px"></div>')
await p.addScriptTag({path:'ui/management.js'})
for(let page of [1]){
await p.evaluate(page=>{
const n=document.querySelector('#app')
const root=n.shadowRoot||n.attachShadow({mode:'open'})
window.old?.close()
window.old=__ptReact(root,{page,prices:{},data:{rows:Array.from({length:15},(_,i)=>[Date.now()-i*300000,'GPT-6.3 Astra (High) '+i,'cod',1000,40000,500,0,10000,'abc','r'+i]),errors:[],quota:{t:Date.now(),windows:[[10,10080,1800000000]]}}},()=>{})
},page)
await p.waitForTimeout(400)
const speed=p.locator('td.numeric[data-pt-tip]').first()
await speed.hover({timeout:2500})
await p.locator('.pt-tip-pop[data-open=true]').waitFor({timeout:1800})
console.log('tip',await p.locator('.pt-tip-pop').innerText())
const button=p.locator('[data-testid=agy-model-filter]')
await button.click({timeout:2500})
const menu=p.locator('.codex-pt-menu:visible')
console.log(await menu.boundingBox())
await p.screenshot({path:'work/menu.png',clip:{x:470,y:65,width:625,height:400}})
await p.keyboard.press('ArrowDown')
await p.keyboard.press('Enter')
console.log(await button.innerText(),await menu.count(),await p.locator('tbody tr').count())
await button.click()
await p.keyboard.press('Escape')
console.log('esc',await menu.count())
await button.click()
await button.click()
console.log('toggle',await menu.count())
}
}finally{await b.close()}



