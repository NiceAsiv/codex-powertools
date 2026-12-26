import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const browser=await chromium.launch({channel:'chrome',headless:true,chromiumSandbox:true})
try{
  const page=await browser.newPage({offline:true,viewport:{width:1340,height:915}})
  page.setDefaultTimeout(3500)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('unexpected network')})
  await page.setContent(fs.readFileSync('Preview.html','utf8'))
  await page.evaluate(()=>document.fonts.ready)
  const locale=lang=>page.evaluate(lang=>{document.documentElement.lang=lang;return pt.probe().locale},lang)
  const entry=page.locator('[data-powertools-entry]')
  const dialog=page.locator('[data-codex-powertools=dashboard]')
  const go=name=>dialog.locator('[data-tab='+name+']').click()
  const category=name=>dialog.locator('[data-group='+name+']').click()
  const click=name=>dialog.locator('[data-detect='+name+']').click()
  const choose=async label=>{
    await dialog.locator('[data-picker=language]').click()
    await dialog.getByRole('option',{name:label,exact:true}).click()
  }
  const target={model:'gpt-5.4',effort:'high',tier:'priority'}
  const reply=async job=>page.evaluate(({target,job})=>{
    const q=pt.probe().detect
    pt.detection({id:demo.id,target,job,received:q?.command?.seq||0})
    return q?.command?.action
  },{target,job})
  const result={started:Date.now(),result:{used:3,date:'2026-06-01',decision:'scored',rows:[
    {name:'Reference A',score:0.961,probability:.913},{name:'Reference B',score:.544,probability:.063},{name:'Reference C',score:.438,probability:.024}
  ]}}
  await entry.click()
  await go('settings')
  await category('bar')
  const shortcut=dialog.locator('[data-pref=dubiasShortcut]')
  assert.equal(await shortcut.isChecked(),false)
  assert.equal(await dialog.locator('[data-pref=popoverTools]').isChecked(),false)
  assert.equal(await dialog.locator('[data-pref=popoverCharts]').isChecked(),true)
  await shortcut.check()
  await dialog.locator('[data-close]').click()
  await page.locator('.chip.context').click()
  assert.equal(await page.locator('section[popover] .chat-tools').isVisible(),false)
  await page.locator('[data-open-detection]').click()
  assert.ok(await dialog.locator('[data-detection]').isVisible())
  assert.equal(await reply(null),undefined)
  assert.equal(await dialog.locator('[data-detect=start]').innerText(),'开始检测')
  await click('start')
  assert.equal(await reply({started:Date.now(),step:1,busy:true}),'start')
  await click('stop')
  assert.equal(await reply({error:'cancelled',started:Date.now()}),'stop')
  await click('start')
  assert.equal(await reply(result),'start')
  assert.match(await dialog.locator('[data-detection]').innerText(),/91\.3%/)
  await dialog.screenshot({path:'dist/detection-zh.png'})
  assert.equal(await locale('en-US'),'en')
  await category('bar')
  assert.ok(await shortcut.isChecked())
  await category('model')
  await reply(result)
  assert.equal(await dialog.locator('[data-detect=start]').innerText(),'Run test')
  await dialog.screenshot({path:'dist/detection-en.png'})
  await category('general')
  await choose('简体中文')
  assert.equal(await locale('en-US'),'zh')
  await choose('跟随 Codex')
  assert.equal(await locale('fr-FR'),'en')
  assert.equal(await locale('zh-Hans'),'zh')
  await choose('English')
  assert.equal(await locale('zh-CN'),'en')
  assert.equal(await entry.count(),1)
  const assertEnglish=async where=>{
    const zh=await dialog.evaluate(el=>{
      const labels=[el.innerText,...Array.from(el.querySelectorAll('[title],[aria-label],[placeholder]'),n=>[n.title,n.ariaLabel,n.placeholder].join(' '))]
      return [...new Set(labels.join('\n').match(/[\u3400-\u9fff]+/gu)||[])]
    })
    if(zh.length)errors.push(where+': '+zh.join(' '))
  }
  for(const width of [1340,760,540,420,320]){
    await page.setViewportSize({width,height:900})
    for(const tab of ['overview','events','errors','quota','prices','settings']){
      await go(tab)
      if(tab==='overview')await dialog.locator('.tiles').waitFor()
      if(tab==='errors'){
        if(await dialog.locator('.scroll-x').evaluateAll(nodes=>nodes.some(n=>n.scrollWidth>n.clientWidth+2)))errors.push('error table overflow '+width)
        if(width===320)await dialog.screenshot({path:'dist/issues-narrow.png'})
      }
      if(tab==='prices'){
        await dialog.locator('[data-tier=batch]').click()
        await dialog.locator('[data-processing=flex]').click()
        assert.equal(await dialog.locator('[data-processing=flex]').getAttribute('aria-pressed'),'true')
        if(await dialog.locator('.price-choice .segments').evaluateAll(nodes=>nodes.some(n=>n.scrollWidth>n.clientWidth+2)))errors.push('pricing options overflow '+width)
        if(await dialog.locator('.scroll-x').evaluateAll(nodes=>nodes.some(n=>n.scrollWidth>n.clientWidth+2)))errors.push('price table overflow '+width)
        if(width===320)await dialog.screenshot({path:'dist/price-narrow.png'})
      }
      for(const section of tab==='settings'?['general','bar','chat','system','stats','model']:['']){
        if(section)await category(section)
        if(section==='model')await reply(result)
        if(width===1340)await assertEnglish(tab+' '+section)
        const overflow=await dialog.evaluate(el=>['header','article','.content','[data-detection]'].filter(s=>{
          const n=el.querySelector(s)
          return n&&n.scrollWidth>n.clientWidth+2
        }))
        if(overflow.length)errors.push([width,tab,section,overflow])
        if(tab==='overview'&&width===1340){
          assert.doesNotMatch(await dialog.locator('.tiles').innerText(),/\b1 (errors|retries|cache alerts)\b/)
          await dialog.screenshot({path:'dist/overview-en.png'})
        }
      }
    }
  }
  await page.setViewportSize({width:1300,height:850})
  await dialog.locator('[data-close]').click()
  await page.locator('.chip.context').click()
  const panel=page.locator('section[popover]')
  assert.match(await panel.innerText(),/Context window/)
  assert.ok(!/[\u3400-\u9fff]/.test(await panel.innerText()))
  assert.deepEqual(errors,[])
  console.log('OK: automatic locale, explicit overrides, 6 tabs, 6 settings groups, 5 widths, Dubias shortcut, synthetic start, cancel, scores, no HTTP')
}finally{await browser.close()}
