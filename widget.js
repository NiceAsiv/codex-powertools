(function mount(d,anchor){
const id='codex-power-tools'
let host=document.getElementById(id)
if(!anchor){host?.remove();return}
if(host&&(!host.dataset.more||host.parentElement!==anchor)){host.remove();host=null}
if(!host){
 host=document.createElement('span');host.id=id;host.dataset.more="1";anchor.append(host)
 const root=host.attachShadow({mode:'open'})
 root.innerHTML=`<style>
 :host{display:inline-flex;align-items:center;gap:4px;flex:none;font:12px/1.5 "Segoe UI","Microsoft YaHei",sans-serif;color:#999aa4;font-variant-numeric:tabular-nums}
 *{box-sizing:border-box}button{display:flex;align-items:center;gap:7px;padding:5px 7px;border:none;background:none;font:inherit;color:inherit;font-weight:600;border-radius:7px;cursor:pointer}button:hover,button.on{background:#8882;color:#eee}
 i{width:14px;height:14px;border-radius:50%;background:conic-gradient(currentColor var(--used),#6667 0);mask:radial-gradient(circle,transparent 47%,black 50%)}
 section{position:fixed;inset:auto;margin:0;background:#141418;color:#96969f;border:1px solid #303036;box-shadow:0 10px 32px #0006;border-radius:13px;padding:10px 12px;width:288px;max-width:96vw;overflow:auto;scrollbar-width:thin}
 div{display:flex;align-items:center;justify-content:space-between;min-height:24px;gap:7px}b{color:#ededf0;font-weight:600}small{font-size:11px}hr{border:0;border-top:1px solid #ffffff10;margin:10px -12px}em{background:#27272c;border-radius:5px;padding:1px 6px;font:11px/16px inherit;font-style:normal}
 article{margin:7px 0 5px;background:#1b1b20;border:1px solid #2b2b31;border-radius:9px;padding:5px 9px;font-size:11px}
 svg{display:block}article svg{width:100%;cursor:crosshair}footer{border-top:1px solid #ffffff10;padding-top:4px}label{flex:1;color:#cccdd4}strong{width:46px;text-align:right;color:#ddd}u{width:9px;height:9px;border-radius:3px}aside{height:7px;border-radius:5px;background:#29292e;overflow:hidden;display:flex;gap:1px;margin:6px 0 9px}aside span{height:100%}
 details{padding-left:18px}summary{display:flex;align-items:center;gap:7px;margin-left:-24px;padding:6px 7px;border-radius:7px;cursor:pointer;user-select:none;color:#eee;font-weight:600}summary:hover,summary:focus-visible{background:#202025}summary::after{content:"";width:4px;height:4px;border:solid currentColor;border-width:0 1px 1px 0;transform:rotate(-45deg)}details[open]>summary::after{transform:rotate(45deg)}details details{padding-left:9px}details details summary{color:#9999a3;font-weight:400;margin-left:-16px}details details summary::after{order:-1}summary small{margin-left:auto}details div{overflow-wrap:anywhere}details b{white-space:nowrap}
 section{background:var(--color-surface-tertiary,light-dark(#fff,#141418));color:var(--color-text-secondary,light-dark(#555,#aaa));border-color:color-mix(in srgb,currentColor 25%,transparent)}section b,section strong,section summary,section label{color:var(--color-text-primary,light-dark(#171717,#eee))}section article,section em,section aside,section summary:hover{background:var(--color-surface-secondary,light-dark(#eee,#242429));border-color:transparent}section hr{border-color:color-mix(in srgb,currentColor 18%,transparent)}
</style><button aria-label="上下文窗口"><i></i><span></span></button><button aria-label="会话统计"><svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="8" cy="8" r="6.5"/><path d="M4 9a4 4 0 0 1 8 0M8 10l3-4"/></svg><span></span></button><section popover="manual"></section>`
 const buttons=[...root.querySelectorAll('button')],panel=root.querySelector('section')
 let active=-1,pinned=false,timer
 function close(){panel.hidePopover();active=-1;pinned=false;buttons.forEach(b=>b.className='')}
 function show(n){
 active=n;buttons.forEach((b,i)=>b.className=i===n?'on':'')
 const r=buttons[n].getBoundingClientRect()
 panel.style.cssText='width:'+(n?288:320)+'px;bottom:'+(innerHeight-r.top+6)+'px;right:'+Math.max(5,innerWidth-r.right-12)+'px;max-height:'+Math.max(80,r.top-12)+'px'
 render(panel,host.data,n);panel.showPopover()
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
 const hidden=k=>p.enabled===false||p[k]===false
 pref.textContent=(hidden('context')?'button:first-of-type{display:none}':'')+(hidden('speed')?'button:nth-of-type(2){display:none}':'')+(p.icons?'button span{display:none}':'')+(p.mono?'button{filter:grayscale(1)}':'')
 if(active>=0)close()
 }
 applyPrefs();listen('pt-preferences',applyPrefs)
 const check=setInterval(()=>{if(!host.isConnected){controller.abort();clearInterval(check)}},1500)
 host.update=data=>{
 host.data=data
 const pct=data.last.total_tokens/data.window*100,s=data.series.at(-1).speed
 buttons[0].style.setProperty('--used',pct+'%')
 buttons[0].querySelector('span').textContent=pct.toFixed(1)+'%'
 buttons[1].style.color=s<20?'#e7b425':'#7ab767'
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
 el.innerHTML=`<div>上下文窗口<em>已压缩 ${d.compact} 次</em></div><div><b>已使用 ${pct(l.total_tokens/w*100)}</b>${k(l.total_tokens)} / ${k(w)}</div>`+
 group([['输入',l.input_tokens,blue],['输出',l.output_tokens,'#9b62ee'],['剩余空间',Math.max(0,w-l.total_tokens),'#29292e']],w)+'<hr>输入缓存'+group([['缓存复用上下文',l.cached_input_tokens,blue],['本次新增输入',l.input_tokens-l.cached_input_tokens,gold]],l.input_tokens||1)+'<hr><small>按最近一次请求的输入和输出估算</small>';return
}
const max=Math.max(...a.map(x=>x.speed),1),X=i=>5+i*230/Math.max(1,a.length-1),Y=(x,c)=>50-44*(c?x.cache/100:x.speed/max)
function path(c){return a.map((x,i)=>i?`C${(X(i-1)+X(i))/2} ${Y(a[i-1],c)} ${(X(i-1)+X(i))/2} ${Y(x,c)} ${X(i)} ${Y(x,c)}`:'M5 '+Y(x,c)).join(' ')}
el.innerHTML='会话统计'+row('轮次 / 请求',d.turns+' / '+d.steps)+row('实际模型','<span></span>')+row('累计 Token',k(d.total.total_tokens))+row('平均速度',speed(d.avg))+row('峰值速度',speed(d.peak))+row('最近速度',speed(a.at(-1).speed))+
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
