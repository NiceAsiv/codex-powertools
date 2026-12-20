import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {createSubagents} from './lib/subagents.mjs'
const home=fs.mkdtempSync(path.join(os.tmpdir(),'pt-agents-'))
const dir=path.join(home,'sessions')
fs.mkdirSync(dir)
const read=createSubagents(home)
function fixture(id,parent){
 const file=path.join(dir,id+'.jsonl')
 const write=(type,payload,time=0)=>fs.appendFileSync(file,JSON.stringify({timestamp:new Date(time),type,payload})+'\n')
 write('session_meta',{id,source:{subagent:{thread_spawn:{parent_thread_id:parent,agent_nickname:'Analyst'}}}})
 write('event_msg',{type:'task_started',model_context_window:20000},1000)
 const usage={model:'gpt-6.3-astra',response_id:id,usage:{input_tokens:5000,cached_input_tokens:3000,output_tokens:100,total_tokens:5100}}
 write('token_usage_record',{...usage,thread_id:parent},1200)
 write('token_usage_record',{...usage,thread_id:id},2000)
 write('token_usage_record',{...usage,thread_id:id},2100)
 return write
}
try{
 const write=fixture('one','root')
 fixture('two','one');fixture('other','unrelated')
 const rows=read('root')
 assert.equal(rows.length,2)
 assert.deepEqual(rows.map(r=>r.total),[5100,5100])
 assert.equal(rows[0].speed,100)
 assert.equal(rows[0].active,true)
 write('event_msg',{type:'task_complete'},3000)
 assert.equal(read('root')[0].active,false)
 const browser=await chromium.launch({channel:'msedge'})
 try{
 const page=await browser.newPage({viewport:{width:1000,height:960}})
 await page.setContent('<main style="margin:850px 380px 0;width:280px"></main>')
 await page.addScriptTag({path:'ui/management.js'})
 await page.addScriptTag({content:'window.mount='+fs.readFileSync('widget.js','utf8')})
 await page.evaluate(agents=>mount({compact:0,window:100,last:{total_tokens:40,input_tokens:35,cached_input_tokens:30,output_tokens:5},series:[{speed:80}],agents},document.querySelector('main')),rows)
 await page.locator('button').first().hover({timeout:12000})
 await page.locator('.pt-agent-item').first().waitFor({timeout:12000})
 assert.equal(await page.locator('.pt-agent-item').count(),2)
 assert.match(await page.locator('.pt-agent-item').first().innerText(),/25.5%/)
 await page.locator('section').screenshot({path:'work/agents.png',timeout:12000})
 }finally{await browser.close()}
}finally{fs.rmSync(home,{recursive:true})}
console.log('Subagent ownership, recursion, usage and UI passed')
