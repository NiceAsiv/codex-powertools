import {flushSync} from 'react-dom'
import * as helpers from '../lib/account-helpers.mjs'
const useData=()=>null
const VP=({title,children})=><section className="pt-stack"><h2 style={{fontSize:14}}>{title}</h2>{children}</section>
const TP=({children})=><div className="pt-profile-card">{children}</div>
const UP=({label,children,rightElement})=><div className="pt-row">{label}{children}{rightElement}</div>
const XP=()=>null,Sy=()=>null
const nativeButton=()=>document.querySelector('button[aria-label="打开个人资料菜单"],button[aria-label="Open profile menu"]')
function nativeMenu(settings=false){
 const b=nativeButton()
 if(!b)return
 if(b.getAttribute('aria-expanded')!=='true')b.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,button:0,pointerType:'mouse'}))
 if(settings)setTimeout(()=>[...document.querySelectorAll('[role=menu] [role=menuitem]')].find(e=>/^(设置|Settings)/.test(e.innerText))?.click(),160)
}
function configure(env,q,refresh){
 env.estimates=()=>q?.estimates||[];const name=prefs().privateName?'••••':nativeButton()?.textContent?.trim()||'Codex'
 const plan=String(q?.plan||'Codex').replace(/^promax$/i,'Pro Max')
 const tier={name:plan,id:q?.plan||plan}
 const groups=q?[{displayName:'Codex',buckets:q.windows.filter(w=>[300,10080].includes(w[1])).map(([v,min,reset])=>({bucketId:min===10080?'codex-weekly':'codex-5h',window:min===10080?'weekly':'5h',remainingFraction:1-v/100,resetTimeMs:reset*1000}))}]:[]
 const acct={name,id:'local',tier,groups,syncedAtMs:q?.t,email:''}
 const store={activeId:'local',accounts:[acct]}
 const cap={tier,plan,subscription:D.subscriptionIdentity(tier)}
 const account={groups}
 const opts=env.options,change=env.change
 Object.assign(env,{options:()=>({...opts(),multiAccount:true,accountPrivacyMode:true,accountQuotaWindow:'weekly',...env.prefs}),accounts:()=>store,account:()=>account,accountFetchedAt:()=>q?.t,capabilities:()=>cap,refreshAccountQuotas:async()=>{refresh();return {ok:true}},openNativeSettings:()=>nativeMenu(true),openManagementTab:()=>{document.getElementById('pt-entry')?.click();let attempts=0;const timer=setInterval(()=>{const b=document.getElementById('pt-page')?.shadowRoot?.querySelectorAll('.pt-tab')[3];if(b){b.click();clearInterval(timer)}else if(++attempts>200)clearInterval(timer)},200)},openProfile:()=>nativeMenu(),change:v=>{if('overviewRange'in v)return change?.(v);env.prefs={...env.prefs,...v};env.redraw?.()}})
}
const accountCSS=`
[data-testid="agy-add-account"]{display:flex;align-items:center;gap:6px;padding:6px 12px;border-radius:20px;background:var(--secondary)}
.pt-profile-card{border:1px solid var(--border);border-radius:16px;padding:10px 14px}

.pt-acct-autoswitch,.pt-acct-gemini-btn,.pt-acct-privacy-btn,[data-testid^="agy-account-note"],[data-testid^="agy-rename-account-"],.pt-acct-grip{display:none!important}
.pt-acct-actions button:not([data-pt-allowed]),.pt-acct-table button[aria-label*="编辑"],.pt-acct-table button[aria-label*="删除"]{display:none}
.pt-acct-trigger .pt-label.pt-muted{display:none}.pt-acct-trigger{align-items:center}.pt-acct-trigger .pt-label{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pt-estimate .flex{display:inline-flex;align-items:center;gap:4px}
.pt-estimate svg{vertical-align:middle}
`
const profileStyles=css+tipCSS+theme+accountCSS+basePlanCSS+planCSS+
 ':host{color:var(--foreground);pointer-events:none}.pt-acct-pop-list{padding:0}.pt-acct-mini-grid>:only-child{grid-column:1/-1}.pt-acct-pop-item{pointer-events:none}.pt-acct-pop-item .pt-muted:empty{display:none}'

globalThis.__ptAccount=q=>{
 const b=nativeButton()
 if(!b)return
 let el=document.getElementById('pt-profile')
 if(el?.native!==b){
 globalThis.__ptReleaseProfile?.()
 el?.remove()
 el=document.createElement('div')
 el.id='pt-profile';el.native=b
 el.inert=true
 el.style.cssText='position:relative;flex:1;min-width:0;pointer-events:none'
 if(getComputedStyle(b.parentElement).position==='static')b.parentElement.style.position='relative'
 b.after(el)
 b.style.cssText+=';position:absolute;inset:0;opacity:0;pointer-events:auto'
 const base={options:()=>({language:'zh-CN'}),state:()=>({})}
 function mount(host,card){
 const env={...base,nativeCard:card,nativeTrigger:!card}
 const {AccountSwitcher}=create(env)
 const root=createRoot(host.attachShadow({mode:'open'}))
 return {host,draw(){
 configure(env,el.data,()=>{})
 root.render(<><style>{profileStyles}</style><AccountSwitcher/></>)
 },remove(){root.unmount();host.remove()}}
 }
 const label=mount(el,false)
 let card,key
 const contents=new MutationObserver(sync)
 function sync(){
 contents.disconnect()
 const open=b.getAttribute('aria-expanded')==='true'
 const menu=open?document.getElementById(b.getAttribute('aria-controls')):null
 // Radix can append the portal and workspace row in separate commits.
 if(open&&b.isConnected)contents.observe(document.body,{childList:true,subtree:true})
 const opt=prefs()
 const visible=opt.enabled&&opt.sidebar
 el.style.display=visible?'block':'none'
 b.style.position=visible?'absolute':''
 b.style.opacity=visible?'0':''
 const item=opt.enabled&&opt.accountCard&&menu?.querySelector('[data-testid=workspace-switcher-trigger]')?.closest('[role=menuitem]')
 if(card&&(!card.host.isConnected||card.host.parentElement!==item)){card.remove();card=null}
 if(!item||card)return
 item.querySelector(':scope > [data-pt-native-card]')?.remove()
 const host=document.createElement('div')
 host.inert=true
 host.style.cssText='width:100%;min-width:0;pointer-events:none'
 item.append(host)
 const style=document.createElement('style')
 style.textContent='[role=menuitem]:has(>[data-pt-native-card])>[data-menu-row-content]{position:absolute;opacity:0;pointer-events:none}'
 host.dataset.ptNativeCard=''
 host.append(style)
 const arrow=item.querySelector('[data-menu-row-content] > svg:last-child')
 if(arrow){
 const copy=arrow.cloneNode(true)
 copy.slot='native-chevron'
 host.append(copy)
 }
 card=mount(host,true);flushSync(()=>card.draw())
 }
 const observer=new MutationObserver(sync)
 observer.observe(b,{attributes:true,attributeFilter:['aria-controls','aria-expanded']})
 el.update=data=>{
 const next=JSON.stringify([b.textContent,data,prefs()])
 if(next!==key){key=next;el.data=data;label.draw();card?.draw()}
 sync()
 }
 const redraw=()=>el.update(el.data)
 document.addEventListener('pt-preferences',redraw)
 globalThis.__ptReleaseProfile=()=>{document.removeEventListener('pt-preferences',redraw);observer.disconnect();contents.disconnect();card?.remove();label.remove()}
 }
 if(q!==undefined||!el.data)el.update(q)
}


