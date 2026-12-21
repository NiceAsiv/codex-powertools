(function mount(d,anchor){
const id='codex-power-tools'
let host=document.getElementById(id)
if(!anchor){host?.remove();return}
if(host&&(!host.dataset.more||host.parentElement!==anchor)){host.remove();host=null}
if(!host){
 host=document.createElement('span');host.id=id;host.dataset.more="1";anchor.append(host)
 const root=host.attachShadow({mode:'open'})
 // Ring and SpeedIcon from agy-powertools native-ui.js, MIT. See lib/LICENSE-agy.
 function h(tag,attrs,...children){
 const node=document.createElementNS('http://www.w3.org/2000/svg',tag)
 for(const [key,value] of Object.entries(attrs)){
 if(key==='style')Object.assign(node.style,value)
 else if(key!=='className')node.setAttribute(key==='viewBox'?key:key.replace(/[A-Z]/g,m=>'-'+m.toLowerCase()),value)
 }
 node.append(...children)
 return node
 }
    function Ring({ percent, size = 16 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 18 18', className: 'shrink-0 -rotate-90', 'aria-hidden': true },
        h('circle', { cx: 9, cy: 9, r: 6.5, fill: 'none', stroke: 'currentColor', strokeOpacity: 0.2, strokeWidth: 2 }),
        h('circle', { cx: 9, cy: 9, r: 6.5, fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeDasharray: 40.84,
          strokeDashoffset: 40.84 * (1 - Math.min(100, Math.max(0, percent || 0)) / 100) }));
    }
    function SpeedIcon({ tps }) {
      // Circular dashboard dial inspired by Remix Icon dashboard-2-line, matched 1:1 to Ring (16x16 circle).
      // Logarithmic scale keeps ~47 tok/s near center (0 deg) while still differentiating 100-240+ tok/s models.
      const deg = tps == null
        ? -80
        : Math.round(Math.max(-105, Math.min(105, -105 + (Math.log1p(Math.max(0, Number(tps)) / 15) / Math.log1p(240 / 15)) * 210)));
      return h('svg', { width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeLinecap: 'round', strokeLinejoin: 'round', className: 'shrink-0', 'aria-hidden': true },
        h('circle', { cx: 12, cy: 12, r: 9.1, strokeWidth: 2.15 }),
        h('path', { d: 'M7.7 16.3a6.1 6.1 0 1 1 8.6 0', strokeWidth: 1.55, strokeOpacity: 0.35 }),
        h('line', { x1: 12, y1: 12.2, x2: 12, y2: 6.4, strokeWidth: 2, style: { transformOrigin: '12px 12.2px', transform: `rotate(${deg}deg)`, transition: 'transform 220ms ease-out' } }),
        h('circle', { cx: 12, cy: 12.2, r: 1.5, fill: 'currentColor', stroke: 'none' }));
    }
 root.innerHTML=`<style>
 :host{display:inline-flex;align-items:center;gap:2px;flex:none;color-scheme:inherit;--fg:light-dark(#0a0a0c,#fafafa);--muted:light-dark(#71717a,#92939e);--success:light-dark(#58983f,#89cf6a);--warning:light-dark(#ac830b,#edbe4b);--error:light-dark(#f05151,#ef4747);--secondary:light-dark(rgb(10 10 12/.06),#1e1e22);font:350 12px/16px "Google Sans Flex",system-ui,sans-serif;color:var(--muted);font-variant-numeric:tabular-nums;font-variation-settings:"wdth" 92}
 *{box-sizing:border-box}
 button{display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:0 10px;height:28px;border:0;background:transparent;color:var(--tone,var(--muted));font:inherit;font-variation-settings:inherit;white-space:nowrap;border-radius:9999px;cursor:pointer;transition:color .15s,background-color .15s}
 button:is(:hover,:focus-visible,.on){background:var(--secondary);color:var(--tone,var(--fg))}
 button span{font-variant-numeric:tabular-nums}
 :host>button:first-of-type svg{transform:rotate(-90deg)}
 section{position:fixed;inset:auto;margin:0;background:#141418;color:#96969f;border:1px solid #303036;box-shadow:0 10px 32px #0006;border-radius:13px;padding:10px 12px;width:288px;max-width:96vw;overflow:auto;scrollbar-width:thin}
 div{display:flex;align-items:center;justify-content:space-between;min-height:24px;gap:7px}b{color:#ededf0;font-weight:600}small{font-size:11px}hr{border:0;border-top:1px solid #ffffff10;margin:10px -12px}em{background:#27272c;border-radius:5px;padding:1px 6px;font:11px/16px inherit;font-style:normal}
 article{margin:7px 0 5px;background:#1b1b20;border:1px solid #2b2b31;border-radius:9px;padding:5px 9px;font-size:11px}
 svg{display:block}article svg{width:100%;cursor:crosshair}footer{border-top:1px solid #ffffff10;padding-top:4px}label{flex:1;color:#cccdd4}strong{width:46px;text-align:right;color:#ddd}u{width:9px;height:9px;border-radius:3px}aside{height:7px;border-radius:5px;background:#29292e;overflow:hidden;display:flex;gap:1px;margin:6px 0 9px}aside span{height:100%}
 details{padding-left:18px}summary{display:flex;align-items:center;gap:7px;margin-left:-24px;padding:6px 7px;border-radius:7px;cursor:pointer;user-select:none;color:#eee;font-weight:600}summary:hover,summary:focus-visible{background:#202025}summary::after{content:"";width:4px;height:4px;border:solid currentColor;border-width:0 1px 1px 0;transform:rotate(-45deg)}details[open]>summary::after{transform:rotate(45deg)}details details{padding-left:9px}details details summary{color:#9999a3;font-weight:400;margin-left:-16px}details details summary::after{order:-1}summary small{margin-left:auto}details div{overflow-wrap:anywhere}details b{white-space:nowrap}
 section{background:var(--color-surface-tertiary,light-dark(#fff,#141418));color:var(--color-text-secondary,light-dark(#555,#aaa));border-color:color-mix(in srgb,currentColor 25%,transparent)}section b,section strong,section summary,section label{color:var(--color-text-primary,light-dark(#171717,#eee))}section article,section em,section aside,section summary:hover{background:var(--color-surface-secondary,light-dark(#eee,#242429));border-color:transparent}section hr{border-color:color-mix(in srgb,currentColor 18%,transparent)}
</style><button aria-label="上下文窗口"><span></span></button><button aria-label="会话统计"><span></span></button><section popover="manual"></section>`
 const buttons=[...root.querySelectorAll('button')],panel=root.querySelector('section')
 let muted=false
 let active=-1,pinned=false,timer
 host.closePanel=close
 function close(){panel.hidePopover();active=-1;pinned=false;buttons.forEach(b=>b.className='')}
 function show(n){
 active=n;buttons.forEach((b,i)=>b.className=i===n?'on':'')
 const r=buttons[n].getBoundingClientRect()
 const width=Math.min(innerWidth*.96,n?288:320)
 panel.style.cssText='width:'+width+'px;bottom:'+(innerHeight-r.top+6)+'px;right:'+Math.max(4,Math.min(innerWidth-width-4,innerWidth-r.right-12))+'px;max-height:'+Math.max(80,r.top-12)+'px'
 const scroll=panel.querySelector('.pt-agent-scroll')?.scrollTop||0
 panel.agents?.unmount();panel.breakdown?.unmount()
 render(panel,host.data,n)
 panel.agents=host.data.agents?.length&&globalThis.__ptTrackAgents?.() ? globalThis.__ptRenderAgents?.(panel,host.data.agents,n,scroll):null
 panel.showPopover()
 }
 buttons.forEach((b,n)=>{
 b.onmouseenter=()=>{clearTimeout(timer);if(!pinned&&!n)show(n)}
 b.onclick=e=>{e.preventDefault();e.stopPropagation();if(pinned&&active===n)close();else{pinned=true;show(n)}}
 b.type='button'
 })
 host.onmouseleave=()=>{if(!pinned)timer=setTimeout(close,220)}
 panel.onmouseenter=()=>clearTimeout(timer)
 panel.onmouseleave=host.onmouseleave
 const controller=new AbortController()
 const listen=(event,fn)=>document.addEventListener(event,fn,{capture:true,signal:controller.signal})
 listen('pointerdown',e=>{if(!e.composedPath().includes(host))close()})
 listen('keydown',e=>{if(e.key==='Escape')close()})
 const pref=document.createElement('style');root.append(pref)
 function applyPrefs(){
 let p={}
 try{p=JSON.parse(localStorage.ptPreferences||'{}')}catch{}
 muted=p.mono
 const hidden=k=>p.enabled===false||p[k]===false
 pref.textContent=(hidden('context')?':host>button:first-of-type{display:none}':'')+(hidden('speed')?':host>button:nth-of-type(2){display:none}':'')+(p.icons?':host>button span{display:none}:host>button{width:28px;padding:0}':'')
 if(active>=0)close();if(host.data)host.update(host.data)
 }
 applyPrefs();listen('pt-preferences',applyPrefs)
 const check=setInterval(()=>{if(!host.isConnected){panel.breakdown?.unmount();panel.agents?.unmount();controller.abort();clearInterval(check)}},1500)
 host.update=data=>{
 host.data=data
 const pct=data.last.total_tokens/data.window*100,s=data.series.at(-1).speed
 const ring=Ring({percent:pct})
 buttons[0].querySelector('svg')?.remove();buttons[0].prepend(ring)
 const dial=SpeedIcon({tps:s}),old=buttons[1].querySelector('svg')
 if(old)old.querySelector('line').style.transform=dial.querySelector('line').style.transform
 else buttons[1].prepend(dial)
 const colors=[pct>=95?'error':pct>=80?'warning':null,s>=60?'success':s<25?'warning':null]
 buttons.forEach((btn,i)=>btn.style.setProperty('--tone',!muted&&colors[i]?'var(--'+colors[i]+')':''))
 buttons[0].querySelector('span').textContent=pct.toFixed(1)+'%'

 buttons[1].querySelector('span').textContent=s.toFixed(1)+' tok/s'
 if(active>=0)show(active)
 }
}
host.update(d)
function render(el,d,n){
const expanded=[...el.querySelectorAll('details')].map(e=>e.open),scroll=el.scrollTop
const {last:l,window:w,series:a}=d,k=x=>x>=1e6?(x/1e6).toFixed(2)+'M':x>=1000?(x/1000).toFixed(1)+'k':x,
 pct=x=>x.toFixed(1)+'%',time=x=>(x>=60000?Math.floor(x/60000)+'分':'')+(x%60000/1000).toFixed(1)+'秒',speed=x=>x.toFixed(1)+' tok/s',
 row=(x,y)=>`<div>${x}<b>${y}</b></div>`,blue='#456be5',green='#7cb56a',gold='#ffc52c',
 group=(items,base)=>'<aside>'+items.map(([x,v,c])=>`<span style="width:${v/base*100}%;background:${c}"></span>`).join('')+'</aside>'+items.map(([x,v,c])=>`<div><u style="background:${c}"></u><label>${x}</label>${k(v)}<strong>${pct(v/base*100)}</strong></div>`).join('')
if(!n){
 const detailed=d.detail&&globalThis.__ptBreakdown
 el.innerHTML=`<div>上下文窗口<em>已压缩 ${d.compact} 次</em></div><div><b>已使用 ${pct(l.total_tokens/w*100)}</b>${k(l.total_tokens)} / ${k(w)}</div>`+
 (detailed?'<div id="context-details"></div>':group([['输入',l.input_tokens,blue],['输出',l.output_tokens,'#9b62ee'],['剩余空间',Math.max(0,w-l.total_tokens),'#29292e']],w))+'<hr>输入缓存'+group([['缓存复用上下文',l.cached_input_tokens,blue],['本次新增输入',l.input_tokens-l.cached_input_tokens,gold]],l.input_tokens||1)+'<hr><small>'+(detailed?'分类为本地估算 · '+(d.detail.scaled?'已按实际总量等比校准':'其他开销按请求差额拆分'):'按最近一次请求的输入和输出估算')+'</small>'
 const fp=d.fingerprint
 if(fp){
 const box=document.createElement('main')
 box.id='pt-fingerprint'
 box.innerHTML='<hr><div>Dubias · 独立检测<button type="button" style="height:22px;padding:0 6px">模型检测 ›</button></div><div><b style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap"></b><strong></strong></div><small></small>'
 const top=box.querySelector('b')
 top.textContent=fp.candidate||fp.model
 top.title=fp.candidate?'参考库最接近的候选 · 检测目标 '+fp.model:fp.model
 box.querySelector('strong').textContent=Number.isFinite(fp.probability)?pct(fp.probability*100):''
 const date=fp.start?new Date(fp.start).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}):''
 box.querySelector('small').textContent=fp.used!=null?
 (fp.candidate?(fp.legacy?'同模型上次检测':'本会话配置'):'无法判断')+' · '+fp.used+'/3 样本 · '+date:
 fp.status||'暂无本会话配置的独立检测结果'
 box.title='独立临时请求的参考库排名，不能验证当前回复'
 box.querySelector('button').onclick=()=>{
 const page=document.getElementById('pt-page'),entry=document.getElementById('pt-entry')
 host.closePanel()
 if(page){const tab=page.closest('[role=tabpanel]');if(tab?.id)[...document.querySelectorAll('[role=tab]')].find(b=>b.getAttribute('aria-controls')===tab.id)?.click();page.showDubias?.()}
 else if(entry){entry.dubias=true;entry.click()}
 }
 el.insertBefore(box,el.lastElementChild.previousElementSibling)
 }
 if(detailed)el.breakdown=globalThis.__ptBreakdown(el,d,k)
 el.scrollTop=scroll
 return
}
const max=Math.max(...a.map(x=>x.speed),1),X=i=>5+i*230/Math.max(1,a.length-1),Y=(x,c)=>50-44*(c?x.cache/100:x.speed/max)
function path(c){return a.map((x,i)=>i?`C${(X(i-1)+X(i))/2} ${Y(a[i-1],c)} ${(X(i-1)+X(i))/2} ${Y(x,c)} ${X(i)} ${Y(x,c)}`:'M5 '+Y(x,c)).join(' ')}
el.innerHTML='会话统计'+row('轮次 / 请求',d.turns+' / '+d.steps)+row('实际模型','<span></span>')+row(d.agents?.length?'主会话累计 Token':'累计 Token',k(d.total.total_tokens))+row('平均速度',speed(d.avg))+row('峰值速度',speed(d.peak))+row('最近速度',speed(a.at(-1).speed))+
`<article><div>近期吞吐与缓存<small>近 ${a.length} 次 均值 ${a.reduce((s,x)=>s+x.speed,0)/a.length|0} tok/s</small></div>
<svg viewBox="0 0 240 56"><defs><linearGradient id="fill" x2="0" y2="1"><stop stop-color="#4274fa" stop-opacity=".27"/><stop offset="1" stop-color="#4274fa" stop-opacity="0"/></linearGradient></defs><path d="${path(false)} L235 55H5Z" fill="url(#fill)"/><path d="M5 28H235" stroke="#fff3" stroke-dasharray="3 3"/>${[false,true].map(c=>`<path d="${path(c)}" stroke="${c?green:'#467cff'}" fill="none" stroke-width="1.6"/><circle r="2.6" fill="${c?green:blue}"/>`).join('')}</svg><div><span>🔹 速度 (tok/s)</span><span>🟢 缓存命中率 (%)</span></div><footer></footer></article>`+
 row('累计缓存命中',pct(d.total.cached_input_tokens/d.total.input_tokens*100))+
 '<details><summary>更多统计</summary>'+
 row('输入（未缓存）',k(d.total.input_tokens-d.total.cached_input_tokens))+row('缓存读取',k(d.total.cached_input_tokens))+row('输出',k(d.total.output_tokens))+
 row('　思考 Token',k(d.total.reasoning_output_tokens||0)+' ('+Math.round(100*(d.total.reasoning_output_tokens||0)/Math.max(1,d.total.output_tokens))+'%)')+
 row('请求次数',d.steps)+row('错误次数',d.errors||'—')+row('自动重试',d.retries||'—')+row('工具调用',d.calls)+
 '<details><summary>按模型分布<small>'+d.models.length+'</small></summary>'+d.models.map(([,tokens])=>row('<span></span>',k(tokens)+' Token')).join('')+'</details></details><hr>'+row('请求用时（估算）',time(d.elapsed))+row('工具用时（估算）',time(d.tools))+row('上轮首 Token 延迟',d.ttft==null?'—':time(d.ttft))+'<small>速度含等待首字的时间，按请求完成刷新</small>'
el.querySelectorAll('details details div span').forEach((e,i)=>e.textContent=d.models[i][0])
el.querySelectorAll('details').forEach((e,i)=>e.open=!!expanded[i])
el.scrollTop=scroll
el.querySelector('b span').textContent=d.model
const svg=el.querySelector('svg')
function focus(i){let x=a[i];svg.querySelectorAll('circle').forEach((c,j)=>{c.setAttribute('cx',X(i));c.setAttribute('cy',Y(x,j))});el.querySelector('footer').textContent='输出 '+x.tokens+'　'+speed(x.speed)+'　'+pct(x.cache)}
svg.onmousemove=e=>focus(Math.max(0,Math.min(a.length-1,Math.round(((e.clientX-svg.getBoundingClientRect().left)/svg.clientWidth*240-5)/230*(a.length-1)))))
svg.onmouseleave=()=>focus(a.length-1);svg.onmouseleave()
}
})
