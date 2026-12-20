import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const catalog=()=>[{model:'gpt-6.3-astra',efforts:['high']}]
const b=await chromium.launch({channel:'msedge'})
try{
 const p=await b.newPage({viewport:{width:1080,height:820}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.setContent('<div id="app" style="height:800px"></div>')
 await p.addScriptTag({path:'ui/management.js'})
 await p.evaluate(catalog=>__ptReact(document.getElementById('app').attachShadow({mode:'open'}),{page:4,prices:{},data:{catalog,rows:[],errors:[]}},()=>{}),catalog())
 const table=p.locator('.pt-pricing')
 await table.waitFor({timeout:4000})
 assert.equal(await table.locator('tbody tr').count(),catalog().length)
 const values=[]
 for(const color of ['light','dark','light']){
 await p.evaluate(color=>{document.documentElement.style.colorScheme=color},color)
 values.push(await p.locator('.pt-page').evaluate(e=>getComputedStyle(e).backgroundColor))
 }
 assert.equal(values[0],values[2])
 assert.notEqual(values[0],values[1])
 assert.deepEqual(errors,[])
 console.log('Theme switch',values)
}finally{await b.close()}
