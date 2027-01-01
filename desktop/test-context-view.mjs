// Simulated usage stream. No user session files, network calls or client restart.
import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {testLiveSpeed} from './test-live-speed.mjs'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))

// The first poll containing an updated usage record must already include its
// breakdown. Logging unrelated events or closing the pane should cost no work.
const native=fs.readFileSync('native.mjs','utf8')
const part=native.slice(native.indexOf('let lastId,'),native.indexOf('async function tick('))
let count=0,bytes=1,used=20,reply,historyActive,contextActive
const probe={id:'demo',contextOpen:false}
const refresh=runInNewContext(part+'\nrefresh',{
  process:{argv:['--once']},tray:null,smoke:false,phase:'',managed:false,detection:{busy:false},lastTargets:1,
  trace:()=>{},host:{sync:()=>{}},deliver:()=>{},locate:()=>true,
  fs:{writeFileSync:()=>{},statSync:()=>({mtimeMs:1,size:bytes})},path:{join:()=>''},
  stats:()=>({usage:{total_tokens:used}}),
  history:{setActive:value=>{historyActive=value}},
  backend:{setActive:value=>{contextActive=value},inspect:async()=>{count++;return {result:{total:used}}}}
})
const poll=async()=>{
  reply=null
  await refresh(async expression=>{
    if(expression.includes('.probe()'))return probe
    const params=expression.match(/\.receive\(\.\.\.(.*)\)$/)
    if(!params)throw Error('Unexpected bridge call')
    reply=JSON.parse(params[1])
    probe.revision=reply[1]
  })
}
await poll();assert.equal(count,0)
assert.deepEqual([contextActive,historyActive],[false,false])
probe.contextOpen=probe.need=true
await poll();assert.equal(count,1);assert.equal(reply[3].total,20)
assert.equal(contextActive,true)
probe.need=false
used=25;bytes++;await poll()
assert.equal(count,2);assert.equal(reply[3].total,reply[2].usage.total_tokens)
bytes++;await poll();assert.equal(count,2)
probe.contextOpen=false;bytes++;used=30;await poll();assert.equal(count,2)
probe.historyOpen=true;await poll()
assert.deepEqual([contextActive,historyActive],[false,true])
probe.contextOpen=probe.hidden=true;await poll()
assert.deepEqual([contextActive,historyActive],[false,false])
probe.hidden=false;probe.paused=true;await poll()
assert.deepEqual([contextActive,historyActive],[false,false])
console.log('OK: synchronized context delivery, no idle or closed-panel classification')

const browser=await chromium.launch({channel:'chrome',headless:true,chromiumSandbox:true})
try{
  await testLiveSpeed(browser)
  for(const [width,height,lang] of [[1050,980,'zh-CN'],[710,735,'zh-CN'],[430,590,'en-US'],[320,440,'zh-CN']]){
    const page=await browser.newPage({offline:true,viewport:{width,height},deviceScaleFactor:1.5})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.setContent(fs.readFileSync('Preview.html','utf8'))
    await page.evaluate(async lang=>{
      document.documentElement.lang=lang
      document.body.classList.add('dark')
      pt.probe()
      await document.fonts.ready
      globalThis.host=document.querySelector('[data-powertools-inline]').shadowRoot
      globalThis.box=host.querySelector('section')
      globalThis.tick=(i,mode='ready',compact=0)=>{
        const u=stats.usage
        const add=i*120
        const usage={...u,input_tokens:u.input_tokens+add,total_tokens:u.total_tokens+add}
        const g=structuredClone(details.context)
        g.total=usage.total_tokens
        g.categories[0].tokens+=add
        g.categories[0].children=Array.from({length:18},(_,i)=>({label:'item '+i,tokens:i}))
        if(i%2){
          g.categories[0].tokens-=300
          g.categories.splice(0,0,{label:'规则',tokens:300})
        }
        if(mode==='mismatch')g.total-=20
        return pt.receive(demo.id,'step'+i,{...stats,usage,compact,steps:i},
          mode==='delay'?undefined:mode==='missing'?null:g)
      }
      tick(0)
    },lang)
    await page.locator('.chip.context').click()
    const state=await page.evaluate(async()=>{
      const r=()=>box.getBoundingClientRect()
      const frame=()=>new Promise(ok=>requestAnimationFrame(()=>ok()))
      const element=s=>box.querySelector(s)
      const row=()=>element('.context-list details[data-group="消息"]')
      const samples=[]
      const check=()=>{
        samples.push([r().top,r().height])
        if(!row()?.open)throw Error('Expanded group lost')
        if(host.activeElement!==row().querySelector('summary'))throw Error('Lost focus')
        if(!box.matches(':popover-open')||element('.pin').ariaPressed!=='true')throw Error('Pin lost')
        if(element('.context-placeholder')||/正在拆分|Calculating|输出（含推理）/.test(box.innerText))throw Error('Loading flash')
      }
      await frame()
      const original=r().height
      row().open=true
      row().querySelector('summary').focus({preventScroll:true})
      await frame()
      const scroller=()=>element(box.hasAttribute('data-short')?'.body':'.context-list')
      scroller().scrollTop=66
      const scroll=scroller().scrollTop
      for(let i=1;i<=24;i++){
        const old=row(),before=element('.hero').textContent
        tick(i,'delay')
        check()
        if(row()!==old||element('.hero').textContent!==before||!pt.probe().need)throw Error('Dropped coherent snapshot')
        if(i%3===0){tick(i,'mismatch');check()}
        tick(i);check()
        if(scroller().scrollTop!==scroll)throw Error('Scroll moved')
        if(!element('.hero .sub').title.startsWith((83205+i*120).toLocaleString('en-US')+' /'))throw Error('Stale counts')
        if(i%4===0)await frame()
      }
      const bound=r().top>=0&&r().bottom<=innerHeight&&r().left>=0&&r().right<=innerWidth
      const fits=box.scrollWidth<=box.clientWidth+1&&r().width<=320&&original<=362&&
        element('.chat-tools').hidden&&!element('[data-open-detection]')&&box.querySelectorAll('.meter').length===2
      row().open=false
      scroller().scrollTop=0
      tick(26,'delay',1)
      if(row()||!element('.context-placeholder'))throw Error('Snapshot survived compaction')
      tick(26,'ready',1)
      if(!row())throw Error('Missing post-compaction breakdown')
      tick(27,'missing',1);tick(27,'missing',1)
      if(row()||pt.probe().need||element('.context-placeholder'))throw Error('Unavailable data not settled')
      tick(28,'ready',1)
      document.querySelector('main').dataset.aboveComposerConversationId='019bfe00-0000-7000-8000-010000000002'
      pt.probe()
      return {heights:[...new Set(samples.map(x=>x[1]))],tops:[...new Set(samples.map(x=>x[0]))],
        scroll,original,bound,fits,isolated:!tick(29)&&!box.matches(':popover-open')}
    })
    assert.deepEqual(state.heights,[state.original])
    assert.equal(state.tops.length,1)
    assert.ok(state.bound&&state.fits&&state.isolated&&state.scroll>0,JSON.stringify(state))
    const speed=await page.evaluate(()=>{
      const id=pt.probe().id,chip=host.querySelector('.chip.speed')
      const feed=(n,body)=>pt.receive(id,'request-'+n,{...stats,steps:n,body,series:[{speed:900+n,cache:0}]})
      feed(1,undefined)
      const empty=chip.textContent
      chip.click()
      const blank=!box.querySelector('.plot')&&!box.innerText.includes('901.0')
      feed(2,stats.body)
      const values=new Set()
      for(let i=3;i<=24;i++){
        feed(i,stats.body)
        values.add(chip.textContent)
        if(!box.querySelector('.micro').innerText.includes('94.9%'))throw Error('Cache follows tool')
      }
      const collapsed=box.innerText
      box.querySelector('.more summary').click()
      const expanded=box.innerText
      feed(25,{...stats.body,series:[{...stats.body.series.at(-1),speed:72.9}]})
      return {empty,blank,values:[...values],collapsed,expanded,next:chip.textContent,
        open:box.querySelector('.more').open,plotted:box.querySelector('.plot').ariaValueMax}
    })
    assert.match(speed.empty,/^—/)
    assert.ok(speed.blank)
    assert.deepEqual(speed.values,['146.3 tok/s'])
    assert.ok(!speed.collapsed.includes('924.0')&&speed.expanded.includes('924.0 tok/s'))
    assert.ok(speed.expanded.includes(lang==='en-US'?'Last request rate':'最近请求吞吐量'))
    assert.equal(speed.next,'72.9 tok/s')
    assert.ok(speed.open&&speed.plotted==='1')
    assert.deepEqual(errors,[])
    console.log('OK:',width,height,lang,'24 updates, height',state.original,'focus, scroll, pin, compaction, thread isolation')
    await page.close()
  }
  for(const dark of [false,true]){
    const page=await browser.newPage({offline:true,reducedMotion:'reduce'})
    await page.setContent(fs.readFileSync('Preview.html','utf8'))
    await page.evaluate(dark=>{
      document.body.classList.toggle('dark',dark)
      pt.probe()
      globalThis.setUsage=p=>{
        const total=p*1000
        const usage={...stats.usage,input_tokens:total,output_tokens:0,cached_input_tokens:0,total_tokens:total}
        pt.receive(demo.id,'color-'+p,{...stats,usage,window:100000},null)
      }
      setUsage(40)
    },dark)
    const color=selector=>page.locator(selector).evaluate(el=>getComputedStyle(el).color)
    const chip='.chip.context',green=await color(chip)
    assert.equal(green,dark?'rgb(146, 206, 170)':'rgb(37, 94, 66)')
    const checkSpeed=async expected=>{
      const button=page.locator('.chip.speed')
      const check=async()=>{
        assert.equal(await color('.chip.speed svg'),expected)
        assert.equal(await color('.chip.speed > span'),expected)
      }
      await check()
      await button.hover()
      await page.locator('.chip.speed[aria-expanded=true]').waitFor()
      await check()
      await button.click()
      await page.mouse.move(0,0)
      await page.locator('.pin[aria-pressed=true]').waitFor()
      await check()
      await button.click()
    }
    await checkSpeed(green)
    await page.locator(chip).click()
    const ramp=[]
    for(const p of [60,70,80,87.5,95,100,104,40,82]){
      await page.evaluate(p=>setUsage(p),p)
      const value=await color(chip)
      assert.equal(await color(chip+' svg'),value)
      assert.equal(await color('.hero strong'),value)
      ramp.push(value)
    }
    assert.equal(ramp[0],green)
    assert.equal(ramp[2],dark?'rgb(238, 188, 98)':'rgb(166, 99, 16)')
    assert.equal(ramp[4],dark?'rgb(246, 130, 121)':'rgb(179, 56, 52)')
    assert.equal(new Set(ramp.slice(0,5)).size,5)
    assert.deepEqual(ramp.slice(5,8),[ramp[4],ramp[4],green])
    await page.locator('[data-powertools-entry]').click()
    await page.locator('[data-tab=settings]').click()
    await page.locator('[data-group=bar]').click()
    const preview='.demo-bar span:first-child'
    assert.equal(await color(preview),ramp[8])
    await page.locator('[data-pref=threshold]').fill('82')
    assert.equal(await color(preview),ramp[2])
    assert.equal(await color(chip),ramp[2])
    await page.locator('[data-pref=threshold]').fill('100')
    await page.evaluate(()=>setUsage(100))
    assert.equal(await color(chip),ramp[4])
    await page.locator('[data-pref=warn]').uncheck()
    assert.equal(await page.locator(chip).evaluate(el=>el.style.color),'')
    await page.locator('[data-picker=style]').click()
    await page.getByRole('option',{name:'静谧灰',exact:true}).click()
    await page.locator('[data-close]').click()
    await checkSpeed(dark?'rgb(180, 180, 186)':'rgb(96, 97, 98)')
    await page.close()
    console.log('OK: context colors, preview, thresholds, speed hover and pin in color and gray',dark?'dark':'light')
  }
}finally{await browser.close()}
