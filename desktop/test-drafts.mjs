// Uses the offline preview's memory store and fixture usage only.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'

const browser=await chromium.launch({channel:'chrome',headless:true,chromiumSandbox:true})
try{
  const page=await browser.newPage({offline:true,viewport:{width:1280,height:850}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('network')})
  page.setDefaultTimeout(4000)
  await page.setContent(fs.readFileSync(new URL('Preview.html',import.meta.url),'utf8'))
  const box=page.locator('[data-codex-powertools=dashboard]')
  const click=selector=>box.locator(selector).click()
  const tab=name=>click('[data-tab='+name+']')
  const choose=async(id,label)=>{
    await click('[data-picker='+id+']')
    await box.getByRole('option',{name:label,exact:true}).click()
  }
  const open=async()=>{
    await page.locator('[data-powertools-entry]').click()
    await box.locator('.tiles').waitFor()
  }
  const rate=i=>box.locator('[data-rate="gpt-5.4"][data-column="'+i+'"]')
  const saved=async(suffix='')=>page.evaluate(s=>JSON.parse(memory.get('codex-powertools.prices.v1'+s)||'{}')['gpt-5.4'],suffix)
  const edit='[data-edit-prices]',save='[data-prices] [type=submit]'
  const key='[data-content-search-turn-key]'
  const footer=()=>page.locator(key).getAttribute('data-pt-round')
  await page.evaluate(()=>{
    const node=document.createElement('div')
    node.dataset.contentSearchTurnKey=demo.id
    node.hidden=true
    document.body.append(node)
    const tokens={input:1000000,output:100000,cached:250000}
    const parts=[{...tokens,model:'gpt-5.4',tier:'standard',written:50000,w30:50000,long:false}]
    stats.rounds=[{...tokens,key:'010000000001',requests:1,parts}]
    pt.receive(demo.id,'footer',stats,details.context)
  })
  await open()
  await tab('settings')
  await click('[data-group=chat]')
  await box.locator('[data-pref=footer]').check()
  const original=await footer()
  assert.match(original,/25\.0%/)
  await tab('prices')
  await click(edit)
  const values=[2,3,1,4,5]
  for(const [i,v] of values.entries())await rate(i).fill(String(v))
  await click('[data-band=long]')
  assert.equal(await rate(2).inputValue(),'1')
  await click('[data-tier=fast]')
  assert.equal(await rate(0).inputValue(),'')
  await rate(0).fill('1e')
  assert.match(await box.locator('[data-drafts]').innerText(),/标准.*快速/)
  await tab('overview')
  await tab('prices')
  assert.equal(await rate(0).inputValue(),'1e')
  await click('[data-close]')
  await open()
  await tab('prices')
  for(const bad of ['1e','-1','10000001','0x10','1e-999',' ','<img src=x>']){
    if(bad==='1e')assert.equal(await rate(0).inputValue(),bad)
    else await rate(0).fill(bad)
    await click(save)
    assert.ok(await rate(0).evaluate(el=>el.validity.customError))
    assert.equal(await saved('.fast'),undefined)
  }
  await click('[data-tier=standard]')
  assert.equal(await rate(0).inputValue(),'2')
  await click('[data-tier=fast]')
  assert.equal(await rate(0).inputValue(),'<img src=x>')
  assert.equal(await box.locator('.rates img').count(),0)
  await rate(0).fill('0')
  await click(save)
  assert.deepEqual(await saved('.fast'),[0,null,null,null,null])
  assert.equal(await saved(),undefined)
  assert.equal(await footer(),original)
  await click('[data-tier=standard]')
  await page.evaluate(()=>{memory.set=()=>{throw Error('simulated storage failure')}})
  await click(save)
  assert.match(await box.locator('[role=status]').innerText(),/未能保存单价/)
  assert.equal(await saved(),undefined)
  assert.equal(await footer(),original)
  await page.evaluate(()=>{delete memory.set})
  await tab('events')
  await tab('prices')
  for(const [i,v] of values.entries())assert.equal(await rate(i).inputValue(),String(v))
  await click(save)
  assert.deepEqual(await saved(),values)
  assert.match(await footer(),/\$2\.15/)
  await click(edit)
  await rate(3).fill('')
  await tab('overview')
  await tab('prices')
  assert.equal(await rate(3).inputValue(),'')
  await click(edit)
  assert.equal(await box.locator('[data-drafts]').innerText(),'')
  assert.deepEqual(await saved(),values)
  await tab('settings')
  await click('[data-group=stats]')
  await choose('unit','完整数字')
  assert.match(await footer(),/1,100,000 Token/)
  await choose('currency','CNY (¥)')
  const fx=box.locator('[data-pref=fx]')
  await fx.fill('7')
  await fx.blur()
  assert.match(await footer(),/¥15\.05/)
  await choose('basis','仅 OpenAI 官方价')
  assert.doesNotMatch(await footer(),/¥15\.05/)
  await tab('prices')
  await click(edit)
  assert.match(await box.locator('[data-prices]').innerText(),/用量与费用/)
  assert.equal(await rate(3).inputValue(),'4')
  await click('[data-close]')
  console.log('OK: per-tier drafts, navigation, validation, storage failure, cancel, cost basis and footer units')

  await page.locator('.chip.context').click()
  const rows=page.locator('section[popover] .low .slice')
  async function cache(i,fields,expected){
    await page.evaluate(({i,fields})=>{
      const usage={input_tokens:80,output_tokens:20,total_tokens:100,...fields}
      pt.receive(demo.id,'cache-'+i,{...stats,usage},{total:100,categories:[{label:'输入',tokens:80},{label:'输出（含推理）',tokens:20}]})
    },{i,fields})
    assert.deepEqual(await rows.locator('.q,.num').allTextContents(),expected)
  }
  await cache(1,{input_tokens_details:{cached_tokens:60}},['60','75.0%','20','25.0%'])
  await cache(2,{cached_input_tokens:0,input_tokens_details:{cached_tokens:60}},['0','0.0%','80','100.0%'])
  await cache(3,{},['—','—','—','—'])
  await cache(4,{cached_input_tokens:81},['—','—','—','—'])
  assert.deepEqual(errors,[])
  console.log('OK: nested cache reads, explicit zero, missing and inconsistent counts')
}finally{
  await browser.close()
}
