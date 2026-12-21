// Mirrors the installed Windows client's nested display:contents toolbar.
// Everything here is offline and synthetic. No access to the user's client or profile.
import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const icons=JSON.parse(fs.readFileSync('assets/icons.json','utf8'))
const browser=await chromium.launch({channel:'chrome',headless:true,chromiumSandbox:true})
try{
  const widths=[736,640,580,520,480,420,375,336,300,265,360,520,736]
  for(const scale of [1,1.5,2]){
    const page=await browser.newPage({offline:true,viewport:{width:1100,height:620},deviceScaleFactor:scale})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.on('request',req=>{if(/^https?:/.test(req.url()))errors.push('external request')})
    await page.setContent(fs.readFileSync('Preview.html','utf8'))
    await page.evaluate(async icons=>{
      await document.fonts.ready
      document.body.classList.add('dark')
      document.querySelector('main').style.cssText='position:fixed;left:50%;transform:translateX(-50%);bottom:35px'
      const form=document.querySelector('footer')
      form.removeAttribute('class')
      form.setAttribute('data-composer-footer-responsive','')
      form.innerHTML=`<div class="prompt">给 Codex 发送消息</div><div class="toolbar flex">
      <div class="leftSide col-start-1"><button data-composer-navigation-target="add-context">${icons.plus}</button><div class="permission"><button data-composer-navigation-target="permissions">帮我批准</button></div></div>
      <div class="rightSide col-start-3"><div class="wrap"><div class="model-wrap"><div class="inner"><div class="grow"></div><button data-composer-navigation-target="reasoning">GPT-6.3 Astra 极高</button></div></div>
      <div class="actions"><button class="mic">${icons.microphone}</button><button class="submit">${icons['arrow-up']}</button></div></div></div></div>`
      const style=document.createElement('style')
      style.textContent=`body.dark{background:#171717}body.dark footer{display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:0 5px;background:#353535;color:#eee;border:0;padding:0;border-radius:21px;container-type:inline-size}
      footer .prompt{grid-column:1/-1;padding:16px 14px;height:62px}footer .toolbar.flex{display:flex;grid-column:1/-1;margin:0 8px 8px;gap:0;height:28px}
      footer .leftSide,footer .rightSide,footer .wrap,footer .model-wrap,footer .inner{display:contents}
      footer button{border:0;background:none;display:flex;align-items:center;justify-content:center;height:28px;padding:0 6px;color:inherit;font:500 14px/20px "PowerTools Inter","PowerTools Noto SC",sans-serif;white-space:nowrap;flex:none}
      footer button svg{height:17px;width:17px}footer button:has(svg){width:28px;padding:0}
      footer .permission{flex:2 1 auto;min-width:68px}footer .permission button{color:#bbb}
      footer .grow{flex:1 1 auto}footer .actions{display:flex;flex:none;width:72px;gap:8px;padding-left:8px}
      footer .submit{border-radius:50%;background:white;color:#171717}
      @container (max-width:360px){footer .permission{display:none}footer .actions{width:36px}footer .mic{display:none}}
      @container (max-width:300px){footer button{font-size:12px}}
      `
      document.head.append(style)
      pt.probe()
    },icons)
    const seen=new Set()
    for(const width of widths){
      await page.evaluate(w=>{document.querySelector('main').style.width=w+'px'},width)
      await page.waitForTimeout(115)
      const result=await page.evaluate(()=>{
        pt.probe()
        const bar=document.querySelector('[data-powertools-inline]')
        const model=document.querySelector('[data-composer-navigation-target="reasoning"]').getBoundingClientRect()
        const form=document.querySelector('footer').getBoundingClientRect()
        const box=bar.getBoundingClientRect()
        const right=[...document.querySelectorAll('.actions button')].map(b=>b.getBoundingClientRect()).filter(r=>r.width)
        const labels=[...bar.shadowRoot.querySelectorAll('.chip>span')]
        const separate=!!bar.closest('[data-powertools-line]')
        return {
          order:separate?box.top>=model.bottom-1:box.left>=model.right-1&&box.right<=right[0].left+1,
          bounds:box.left>=form.left-1&&box.right<=form.right+1&&right.at(-1).right<=form.right+1,
          numbers:labels.length===2&&labels.every(e=>e.getBoundingClientRect().width>12&&parseFloat(getComputedStyle(e).fontSize)>=13),
          unit:!!bar.shadowRoot.querySelector('.unit').getBoundingClientRect().width,
          single:document.querySelectorAll('[data-powertools-inline]').length===1,
          mode:separate?'line':bar.hasAttribute('short')?'short':bar.hasAttribute('compact')?'compact':'full'}
      })
      const diagnostic=JSON.stringify({width,scale,...result})
      assert.ok(result.order&&result.bounds&&result.numbers&&result.single,diagnostic)
      if(width===736)assert.ok(result.unit&&result.mode==='full',diagnostic)
      if(scale===1.5&&[736,420].includes(width)){
        await page.locator('footer').screenshot({path:'composer-'+width+'.png',omitBackground:true})
      }
      seen.add(result.mode)
    }
    assert.ok(seen.has('line'))
    assert.deepEqual(errors,[])
    console.log('Responsive OK:',scale,'x',widths.length,'layouts:',[...seen].join(', '))
    await page.close()
  }
}finally{await browser.close()}
