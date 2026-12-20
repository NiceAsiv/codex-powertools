import {chromium} from 'playwright-core'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'msedge'})
try{
const page=await browser.newPage()
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
await page.setContent('<main style="margin:400px 180px"></main>')
await page.addScriptTag({content:'window.mount='+fs.readFileSync('widget.js','utf8')})
for(const theme of ['light','dark']){
 await page.evaluate(theme=>{
 document.documentElement.style.colorScheme=theme
 window.mount({compact:1,window:100,last:{total_tokens:40,input_tokens:35,cached_input_tokens:30,output_tokens:5},series:[{speed:80}]},document.querySelector('main'))
 },theme)
 const b=page.locator('button').first()
 await b.hover({timeout:12000})
 await b.evaluate(n=>n.getAnimations().forEach(a=>a.finish()))
 assert.equal(await b.locator('span').evaluate(n=>getComputedStyle(n).color),theme==='light'?'rgb(10, 10, 12)':'rgb(250, 250, 250)')
 assert.equal(await b.evaluate(n=>n.offsetHeight),28)
 assert.equal(await b.locator('span').innerText(),'40.0%')
 await page.evaluate(()=>{let w=document.querySelector('#codex-power-tools');w.data.last.total_tokens=96;w.update(w.data)})
 await b.evaluate(n=>n.getAnimations().forEach(a=>a.finish()))
 assert.equal(await b.evaluate(n=>getComputedStyle(n).color),theme==='light'?'rgb(240, 81, 81)':'rgb(239, 71, 71)')
 await page.mouse.move(10,10)
 await page.waitForTimeout(260)
}
assert.deepEqual(errors,[])
console.log('Footer hover, ring and semantic colors passed')
}finally{await browser.close()}



