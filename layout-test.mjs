import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'msedge'})
try{
const p=await browser.newPage({viewport:{width:1240,height:860}})
const errors=[]
p.on('pageerror',e=>errors.push(e.message))
await p.setContent('<div id="app" style="height:840px"></div>')
await p.addScriptTag({path:'ui/management.js'})
for(const mode of ['light','dark']){
 await p.evaluate(async mode=>{document.documentElement.style.colorScheme=mode;await document.fonts.ready},mode)
 for(const page of [0,1,2,3,4,5,6]){
 await p.evaluate(page=>{
 const n=document.querySelector('#app')
 const root=n.shadowRoot||n.attachShadow({mode:'open'})
 window.old?.close()
 const t=Date.now()
 window.old=__ptReact(root,{page,prices:{},data:{days:1,rows:Array.from({length:55},(_,i)=>[t-i*1000,'gpt-6.3-astra','Example',5000,12000,50,2,1000,'example',i+1,0,i===0]),errors:[0,1,2].map(i=>[t-i*1000,'Example','测试错误','example','gpt-6.3-astra']),quota:{t,plan:'promax',windows:[[10,10080,t/1000+3000]]}}},()=>{})
 },page)
 const body=p.locator('.pt-page')
 await body.waitFor({timeout:3000})
 if(page===1)assert.equal(await p.locator('.pt-model-cell .pt-routing-tag').filter({hasText:'Fast'}).locator('svg').count(),1)
 if(page===6){
 const send=job=>p.evaluate(job=>window.__ptDubiasReceive({id:'thread',t:{model:'gpt-6.3-astra'},job}),job)
 await send({})
 await p.getByText('一键检测').click()
 assert.equal(await p.evaluate(()=>window.__ptDubiasCommand().action),'start')
 await send({status:'检测完成',result:{decision:'scored',used:3,date:'2026-01-01',results:[{display_name:'Example',model:'example',score:1,probability:.9}]}})
 await p.getByText(/90.0%/).first().waitFor({timeout:2000})
 }
 const styles=sel=>p.locator(sel).first().evaluate(e=>{const s=getComputedStyle(e);return [s.fontSize,s.fontWeight,s.lineHeight,s.padding,e.getBoundingClientRect().height]})
 assert.deepEqual((await styles('.pt-page')).slice(0,3),['14px','350','20px'])
 assert.equal((await styles('.pt-tab'))[4],26)
 if(page===1)assert.equal((await styles('.pt-date'))[4],54.953125)
 if(page===2){
 const info=await styles('.pt-date');console.log(mode,'error row',info)
 assert.deepEqual(info,['12px','400','17.4px','0px 11px',58])
 }
 if(page===4)assert.deepEqual(await styles('.pt-price-controls>button'),['14px','450','20px','0px 10px',28])
 if(page===5){
 assert.equal(await p.locator('.pt-settings-tabs button').count(),6)
 await p.evaluate(()=>{window.__ptNews={tag:'v0.0.0',status:'ahead',newer:false};document.dispatchEvent(new Event('pt-news'))})
 assert.match(await p.locator('.pt-version-status').innerText(),/高于/)
 await p.locator('.pt-changes summary').click()
 assert.ok(await p.locator('.pt-change-item').first().isVisible())
 await p.locator('.pt-changes summary').click()
 for(const tab of await p.locator('.pt-settings-tabs button').all()){
 await tab.click({timeout:3000})
 assert.equal(await p.locator('.pt-about-ver').count(),1)
 }
 await p.locator('[role=switch]').first().click()
 assert.equal(await p.locator('[role=switch]').first().getAttribute('aria-checked'),'true')
 assert.ok(await p.getByText('更新日志',{exact:true}).isVisible())
 assert.equal(await p.locator('.codex-pt-menu:visible').count(),0)
 await p.locator('.pt-settings-search input').fill('自动刷新')
 assert.equal(await p.locator('.pt-codex-setting').count(),1)
 await p.locator('.pt-settings-search input').fill('no-results')
 assert.equal(await p.locator('.pt-empty-state').count(),1)
 }
 }
}
assert.deepEqual(errors,[])
console.log('All seven tabs passed in both themes')
}finally{await browser.close()}
