import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'msedge'})
try{
 const page=await browser.newPage()
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.setContent('<main><button aria-label="打开个人资料菜单">Demo</button></main>')
 await page.addScriptTag({path:'ui/management.js'})
 await page.evaluate(()=>{
 __ptAccount({plan:'promax',windows:[[12,10080,Date.now()/1000+3600]]})
 const b=document.querySelector('main button')
 b.setAttribute('aria-expanded','true')
 b.setAttribute('aria-controls','account-pop')
 })
 await page.evaluate(()=>document.body.insertAdjacentHTML('beforeend','<div id="account-pop" role="menu"></div>'))
 for(let i=0;i<2;i++){
 await page.evaluate(()=>document.getElementById('account-pop').innerHTML='<div role="menuitem"><div data-menu-row-content><span data-testid="workspace-switcher-trigger">Demo</span><svg></svg></div></div>')
 const row=page.locator('.pt-acct-pop-item')
 await row.waitFor({timeout:12000})
 assert.equal(await row.count(),1)
 assert.match(await row.innerText(),/88%/)
 }
 await page.evaluate(()=>document.querySelector('main button').setAttribute('aria-expanded','false'))
 assert.equal(await page.locator('[data-pt-native-card]').count(),0)
 assert.deepEqual(errors,[])
 console.log('First open, delayed portal, row replacement and close passed')
}finally{await browser.close()}
