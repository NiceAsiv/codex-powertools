// Render the README from the actual desktop bundle in an offline, synthetic host.
// Run after build:desktop. The preview has no connection to a running Codex.
import './preview.mjs'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'

const html=fs.readFileSync('Preview.html','utf8')
const browser=await chromium.launch({channel:'chrome',headless:true,chromiumSandbox:true})
const errors=[]
async function offline(width,height,scale=1.25){
  const page=await browser.newPage({offline:true,viewport:{width,height},deviceScaleFactor:scale,
    reducedMotion:'reduce',timezoneId:'UTC'})
  page.setDefaultTimeout(5000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('unexpected network request')})
  await page.clock.setFixedTime(new Date('2026-12-23T16:30:00Z'))
  return page
}

async function render(frame,en){
  // Translate only the fixture shell. The product reads its own locale from <html>.
  const start=html.indexOf('<script>')
  let host=html.slice(0,start)
  if(en)host=host.replace('lang="zh-CN"','lang="en-US"').replace('本地预览 · 示例数据','Local preview · Sample data')
    .replace('新聊天','New chat').replace('自动化','Automations').replace('插件','Plugins').replace('>高<','>High<')
    .replace('向 Codex 发送消息','Message Codex')
  await frame.setContent(host+html.slice(start))
  await frame.evaluate(async()=>{
    holdDemo=true
    pt.probe()
    await document.fonts.ready
  })
}

async function metrics(lang){
  const width=1060,height=860
  const page=await offline(width,height,1.5)
  await page.setContent('<style>body{margin:0;display:flex}iframe{border:none;width:50vw;height:100vh}</style><iframe></iframe><iframe></iframe>')
  let y=height
  for(const [i,frame] of page.frames().slice(1).entries()){
    await render(frame,lang==='en')
    await frame.addStyleTag({content:'header,aside,.tip,.placeholder{visibility:hidden}footer{border-color:#404045}.model{color:#eee}'})
    await frame.evaluate(()=>{
      document.body.classList.add('dark')
      pt.probe()
      pt.receive(demo.id,'dark-demo',stats,details.context)
    })
    await frame.locator(i?'.chip.speed':'.chip.context').click()
    const popover=frame.locator('section[popover]')
    await popover.waitFor()
    assert.ok(await frame.locator('.model').evaluate(m=>m.clientHeight<=24))
    assert.ok(await popover.evaluate(p=>p.scrollHeight<=p.clientHeight+1&&getComputedStyle(p).colorScheme==='dark'))
    await page.mouse.move(0,0)
    y=Math.min(y,(await popover.boundingBox()).y)
  }
  y=Math.max(0,Math.floor(y-22))
  await page.screenshot({path:'metrics-'+lang+'.png',clip:{x:0,y,width,height:height-y}})
  await page.close()
}

async function dashboard(lang){
  const en=lang==='en',suffix=en?'-en':''
  const page=await offline(1340,1260)
  await render(page,en)
  const dialog=page.locator('[data-codex-powertools=dashboard]')
  const el=s=>dialog.locator(s)
  const go=tab=>el('[data-tab='+tab+']').click()
  const theme=dark=>page.evaluate(value=>{document.body.classList.toggle('dark',value);pt.probe()},dark)
  async function shot(name,end,full=false){
    await page.mouse.move(0,0)
    await page.evaluate(async()=>{
      await document.fonts.ready
      await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
    })
    const rect=await dialog.boundingBox(),last=await end.boundingBox()
    const x=full?0:rect.x,y=full?0:rect.y
    const height=Math.ceil(last.y+last.height+(await end.evaluate(e=>e.tagName==='TR'?0:16))-y)
    assert.ok(height>0&&height+y<=page.viewportSize().height,name+' out of bounds')
    if(en)assert.doesNotMatch(await dialog.innerText(),/[\u3400-\u9fff]/)
    await page.screenshot({path:name+'.png',clip:{x,y,width:rect.x+rect.width-x,height},animations:'disabled'})
  }

  await page.locator('[data-powertools-entry]').click()
  await page.evaluate(()=>{
    const report=historySample(),base={model:'gpt-5.4',s:0}
    report.rows.forEach((r,i)=>{if(i%8)delete r.ttft})
    report.rows.push(
      {...base,t:now-12000,input:40000,output:1100,total:41100,cached:35000,ms:10200},
      ...[23,35,54].map((s,i)=>({...base,t:now-s*1000,kind:i===2?'connection':'retry',reason:i===2?'连接中断':'自动重试'})),
      {...base,t:now-6*hour,kind:'error',turnOnly:true,reason:'服务端错误'}
    )
    report.rows.sort((a,b)=>b.t-a.t)
    report.outcomes.push({...base,t:now-6*hour,kind:'turn',ok:false,count:1})
    pt.history(pt.probe().report,report)
  })
  const health=el('.sheet').filter({has:page.locator('.track')}).first()
  await health.waitFor()
  await shot('overview'+suffix,health,true)
  await theme(true)
  await shot('overview'+suffix+'-dark',health,true)
  if(!en){
    await el('[data-picker=range]').click()
    await shot('picker-dark',el('.sheet').filter({has:page.locator('.heat')}),true)
    await page.keyboard.press('Escape')
  }
  await el('[data-integrity] summary').click()
  await shot('integrity-'+lang,el('.issue-links'))
  await go('errors')
  await el('[data-chain] summary').first().click()
  await shot('errors-'+lang,el('.pager'))
  await theme(false)
  if(!en){
    await go('overview')
    await el('[data-source=agent]').click()
    await shot('events-preview',el('tbody tr').nth(7))
  }
  await go('prices')
  await page.evaluate(()=>{const q=pt.probe().price;if(q)pt.pricing(q,priceSample)})
  await el('details.catalog summary').click()
  await shot('price-preview'+suffix,el('details.catalog tbody tr').nth(4))
  await go('settings')
  await el('[data-group=bar]').click()
  await shot('settings-preview'+suffix,el('.pref-section').nth(1))
  await el('[data-group=model]').click()
  await page.evaluate(()=>{
    const rows=[{name:'Reference A',score:.961,probability:.913},{name:'Reference B',score:.544,probability:.063},
      {name:'Reference C',score:.438,probability:.024}]
    pt.detection({id:demo.id,target:{model:'gpt-5.4',effort:'high',tier:'priority'},
      job:{started:now,result:{used:3,date:'2026-12-01',decision:'scored',rows}},received:0})
  })
  await el('[data-detection]').getByText('Reference A',{exact:true}).waitFor()
  await shot('detection-'+lang,el('[data-detection]'))
  if(!en){
    await el('[data-group=stats]').click()
    await el('[data-pref=overviewQuota]').check()
    await el('[data-picker=currency]').click()
    await dialog.getByRole('option',{name:'CNY (¥)',exact:true}).click()
    await el('[data-pref=fx]').fill('7')
    await el('[data-pref=fx]').blur()
    await go('overview')
    await el('[data-overview-quota]').waitFor()
    await shot('quota-overview',el('.tiles'))
  }
  await page.close()
}

try{
  for(const lang of ['zh','en']){
    await metrics(lang)
    await dashboard(lang)
    console.log('Rendered documentation screenshots:',lang)
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
