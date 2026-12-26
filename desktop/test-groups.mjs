// Offline renderer exercise with real gzip decoding and an artificial clock.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {gzipSync} from 'node:zlib'
import {chromium} from 'playwright-core'

const browser=await chromium.launch({channel:'chrome',headless:true,chromiumSandbox:true})
try{
  const page=await browser.newPage({offline:true,viewport:{width:1200,height:860}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(5000)
  await page.setContent(fs.readFileSync(new URL('Preview.html',import.meta.url),'utf8'))
  const panel=page.locator('[data-codex-powertools=dashboard]')
  const el=s=>panel.locator(s),click=s=>el(s).click()
  const go=t=>click('[data-tab='+t+']')
  const at=await page.evaluate(()=>{
    holdDemo=true
    const t=+new Date(2026,2,5,23,59,0)
    Date.now=()=>t
    return t
  })
  const sample={s:0,model:'gpt-5.4'}
  const issue=(seconds,kind='retry',reason='自动重试',s=0)=>({...sample,s,t:at-seconds*1000,kind,reason})
  const usage=(seconds,s=0)=>({...sample,s,t:at-seconds*1000,input:1000,output:20,cached:200,total:1020})
  const rows=[usage(1),...Array.from({length:15},(_,i)=>issue(2+i)),issue(17,'connection','连接中断'),
    issue(12,'retry','自动重试',1),usage(18),issue(19),issue(20),issue(230),issue(231),
    {...issue(241,'error','服务端错误'),turnOnly:true},usage(245,1),usage(246,2)]
  const report={version:'first',at,rows:rows.sort((a,b)=>b.t-a.t),networkAvailable:true,
    sessions:['Orbit','Orbit','Orbit 10'].map((project,i)=>({label:'label'+i,project,projectKey:'k'+i,source:'desktop'})),
    outcomes:[{...sample,t:at-1000,kind:'turn',ok:true}],integrity:{files:3}}
  await page.locator('[data-powertools-entry]').click()
  await page.evaluate(gzip=>pt.history(pt.probe().report,{gzip}),gzipSync(JSON.stringify(report)).toString('base64'))
  await el('[data-integrity]').waitFor()
  const range=value=>el('[data-filter=range]').evaluate((x,v)=>{x.value=v;x.dispatchEvent(new Event('change',{bubbles:true}))},value)
  await range('all')
  await click('[data-project="Orbit · 1"]')
  assert.equal(await el('tbody tr').count(),21)
  assert.equal(await el('tbody').innerText().then(s=>s.includes('label1')||s.includes('label2')),false)
  await click('[data-clear-project]')
  assert.equal(await el('tbody tr').count(),24)
  await go('errors')
  assert.equal(await el('tbody tr').count(),5)
  assert.equal(await el('details[data-chain]').count(),3)
  assert.equal(await el('[data-issue=turn] b').innerText(),'1')
  assert.equal(await el('[data-issue=retry] b').innerText(),'20')
  const chain=el('[data-chain]').first()
  assert.match(await chain.locator('summary').innerText(),/16 条事件 · 重试 15/)
  await chain.locator('summary').click()
  assert.match(await chain.innerText(),/最近 10 条/)
  assert.match(await el('tbody').innerText(),/随后有用量记录/)
  assert.match(await el('tbody').innerText(),/未见后续用量/)
  await page.setViewportSize({width:420,height:760})
  assert.ok(await el('article').evaluate(x=>x.scrollWidth<=x.clientWidth+2))
  await click('[data-issue-view=detail]')
  assert.equal(await el('tbody tr').count(),22)
  await click('[data-issue=turn]')
  assert.equal(await el('tbody tr').count(),1)
  await go('overview')
  await range('today')
  await click('[data-integrity] summary')
  await click('[data-refresh]')
  await page.evaluate(t=>pt.history(pt.probe().report,{version:'second',at:t,base:'first',keep:0,keepOutcomes:1,
    outcomes:[],sessions:[{label:'new',project:'Second',source:'desktop'}],
    rows:[{s:0,model:'gpt-5.4',input:1,output:1,total:2,t:t-1,cached:0}]}),at)
  assert.equal(await el('.tiles strong').first().innerText(),'1')
  assert.match(await el('[data-integrity] .result-rate').nth(1).innerText(),/1 \/ 1/)
  await click('[data-refresh]')
  await page.evaluate(t=>{
    Date.now=()=>t+120000
    pt.history(pt.probe().report,{version:'second',unchanged:true,at:Date.now()})
  },at)
  assert.equal(await el('.tiles').count(),0)
  assert.equal(await el('[data-integrity][open]').count(),1)
  assert.deepEqual(errors,[])
  console.log('OK: gzip, exact project, chains with gaps and responses, separate sessions, narrow layout, zero suffix, midnight without new rows')
}finally{await browser.close()}
