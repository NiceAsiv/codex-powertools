import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import fs from 'node:fs'
fs.mkdirSync('work',{recursive:true})
const b=await chromium.launch({channel:'msedge'})
try{
const p=await b.newPage({viewport:{width:620,height:420},deviceScaleFactor:1.5})
const errors=[]
p.on('pageerror',e=>errors.push(e.message))
await p.setContent('<style>body{margin:0;display:flex}section{width:310px;box-sizing:border-box;padding:12px 24px;background:Canvas;color:CanvasText}section>div{height:44px;display:flex;align-items:center;justify-content:space-between;font:13px Segoe UI;border-bottom:1px solid color-mix(in srgb,CanvasText 8%,transparent)}button{display:none}</style><button aria-label="打开个人资料菜单">Account</button><section style="color-scheme:light"></section><section style="color-scheme:dark"></section>')
await p.addScriptTag({path:'ui/management.js'})
for(const [plan,label] of Object.entries({free:'Free',go:'Go',plus:'Plus',prolite:'Pro 100',pro:'Pro 200',promax:'Pro 500',team:'Business',enterprise:'Enterprise',edu:'Edu'})){
 await p.evaluate(plan=>__ptAccount({plan,t:Date.now(),windows:[]}),plan)
 await p.waitForTimeout(90)
 const name=await p.evaluate(()=>{
 const avatarNode=root=>root.querySelector('.pt-acct-avatar').cloneNode(true);const root=document.querySelector('#pt-profile').shadowRoot,badge=root.querySelector('.pt-acct-plan-mini')
 for(const frame of document.querySelectorAll('section')){
 const div=document.createElement('div')
 div.innerText='ChatGPT'
 const el=document.createElement('span'),s=el.attachShadow({mode:'open'})
 el.style.cssText='display:flex;height:auto;align-items:center;gap:8px';s.append(root.querySelector('style').cloneNode(true),avatarNode(root),badge.cloneNode(true))
 div.append(el);frame.append(div)
 }
 const avatar=root.querySelector('.pt-acct-avatar');if(avatar.dataset.plan!==badge.dataset.plan||getComputedStyle(avatar).color!==getComputedStyle(badge).color)throw Error('Avatar mismatch '+badge.textContent);return badge.textContent
 })
 assert.equal(name,label)
}
await p.evaluate(()=>document.getElementById('pt-profile').remove());assert.deepEqual(errors,[])
await p.screenshot({path:'work/tiers.png'})
}finally{await b.close()}


