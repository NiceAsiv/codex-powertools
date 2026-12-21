(function install(){
const $=s=>document.querySelector(s),nav=$('[data-sidebar-destination="builtin:skills"]')?.closest('[data-sidebar-nav-list]')||$('[data-sidebar-nav-list]')
if(!nav||$('#pt-entry'))return
const base=nav.querySelector('[data-sidebar-destination="builtin:skills"]')||nav.querySelector('button')
if(!base)return
const entry=document.createElement('button')
entry.id='pt-entry';entry.type='button';entry.className=base.className
entry.style.cssText='display:flex;gap:9px;align-items:center;padding-inline:9px;height:var(--nav-item-height,32px)'
entry.innerHTML='<svg width="16" height="16" viewBox="0 0 16 16" stroke="currentColor" fill="none" stroke-linecap="round"><path d="M2 4h3m3 0h6M2 8h7m3 0h2M2 12h2m3 0h7"/><circle cx="6.5" cy="4" r="1.5"/><circle cx="10.5" cy="8" r="1.5"/><circle cx="5.5" cy="12" r="1.5"/></svg>PowerTools'
base.after(entry)
entry.onclick=async()=>{
 const resume=globalThis.__ptResume
 delete globalThis.__ptResume
 if(entry.busy)return
 entry.busy=true
 try{
 $('[aria-label="显示标签页"],[aria-label="Show tabs"]')?.click()
 const panels=()=>[...document.querySelectorAll('[role=tab][aria-controls]')].map(e=>document.getElementById(e.getAttribute('aria-controls'))).filter(e=>e?.dataset.appShellTabPanelController==='right')
 let panel
 for(let i=0;i<24;i++){
 await new Promise(r=>setTimeout(r,100))
 panel=panels().find(p=>p.querySelector('#pt-page'))||panels().find(p=>p.dataset.tabId.startsWith('workspace-new-tab:'))
 if(panel)break
 }
 const floating=!panel
 panel??=panels().find(p=>!p.hidden&&p.getAttribute('aria-hidden')!=='true')||document.body
 const tab=[...document.querySelectorAll('[role=tab]')].find(b=>b.getAttribute('aria-controls')===panel.id)
 tab?.click()
 if(panel.querySelector('#pt-page'))return;$('#pt-page')?.shadowRoot.querySelector('button[title=关闭]')?.click()
 const host=document.createElement('div')
 host.id='pt-page';host.dataset.days='1'
 host.style.cssText='position:'+(panel===document.body?'fixed;left:max(10px,42vw);top:80px':'absolute;left:0;top:0')+';right:0;bottom:0;z-index:50;background:var(--color-surface-tertiary,Canvas);overflow:auto;overscroll-behavior:contain'
 panel.append(host)
 const label=!floating&&tab?.querySelector('span[dir=auto]'),original=label?.textContent
 if(label)label.textContent='PowerTools'
 const under=panel.querySelector(':scope > div.contents')
 if(under&&!floating)under.inert=true
 const shadow=host.attachShadow({mode:'open'})

 let {page=entry.dubias?6:0,filter=null,prices={},data,preset='today'}=resume||{}
 entry.dubias=false
 host.showDubias=()=>{page=6;filter=null;if(data)render()}
 let view
 host.snapshot=()=>({page,filter,prices,data,preset})
 const days=()=>Number(host.dataset.days)
 function request(n){host.dataset.days=n;host.dataset.request=Date.now()}
 function render(){
 const props={data,page,prices,filter,preset}
 if(view)view.update(props)
 else view=globalThis.__ptReact(shadow,props,action)
 }
 function action(k,v){
 if(k==='check')return new Promise(resolve=>{
 const timer=setTimeout(()=>finish({error:'检查超时，请确认启动脚本仍在运行'}),22000)
 function finish(info){clearTimeout(timer);delete host.dataset.check;delete host.onNews;resolve(info)}
 host.dataset.channel=v==='beta'?'beta':'stable';host.onNews=finish;host.dataset.check=crypto.randomUUID()
 })
 if(k==='close'){if(label)label.textContent=original;if(under&&!floating)under.inert=false;view?.close();host.remove();return}
 if(k==='pull')return new Promise((resolve,reject)=>{host.dataset.pull='1';host.done=missing=>{delete host.dataset.pull;host.done=null;missing.length?reject(Error('未更新，保留缓存价格：'+missing.join(', '))):resolve()};request(days())})
 if(k==='interval'){localStorage.ptInterval=v;host.dataset.interval=v;return}
 if(k==='days'){localStorage.ptDays=v;request(v);return}
 if(k==='refresh'){request(days());return}
 if(k==='range'){preset=v;request(({today:1,'24h':2,yesterday:2,week:7,month:30,'30d':30})[v]||30);return}
 if(k==='drill'){filter={...v,seq:Date.now()};page=v.tab==='errors'?2:1}
 if(k==='page'){page=+v;filter=null}
 render()
 }
 host.dataset.interval=localStorage.ptInterval||'15'
 shadow.innerHTML='<p style="color:#999;padding:24px">PowerTools · 正在读取本机用量…</p>'
 host.receive=d=>{if(d.days!==days())return;host.done?.(d.missing||[d.error]);if(d.error){if(!view)shadow.textContent=d.error;return}prices=d.prices||{};data=d;render()}
 if(data)render()
 if(resume){const ready=setInterval(()=>{if(shadow.querySelector('.pt-page')||!host.isConnected){globalThis.__ptRestoring=false;clearInterval(ready)}},150)}
 request(data?.days||Number(localStorage.ptDays)||1)
 }finally{entry.busy=false;entry.dubias=false}
}
if(globalThis.__ptResume)entry.click()
})()
