// Codex PowerTools, a local fork of citizenll/codex-powertools v0.6.1 widget.js.
// See licenses/LICENSE-codex-powertools, LICENSE-agy and LICENSE-phosphor.
(function attachPowerTools(fonts){
  'use strict'
  const translations=/*ENGLISH*/{}
  const key='codex-powertools.display.v1'
  const preference=()=>{try{return JSON.parse(localStorage.getItem(key))?.language}catch{return null}}
  const resolveLocale=choice=>{
    if(choice==='en'||choice==='zh')return choice
    const host=document.documentElement.lang||document.querySelector('#root[lang]')?.lang||navigator.language
    return /^zh(?:[-_]|$)/i.test(host)?'zh':'en'
  }
  // Keep the public bridge stable across language changes. Only PowerTools
  // owns these views. Never replace text in Codex, project names or messages.
  let current,disposed=false
  // An unfinished rate belongs to the window, independent of view and language.
  const priceDrafts=new Map()
  // Native options are device-local and never part of an exported preference set.
  let startupState='',startupCommand=null,startupTimer
  let priceTier='standard',priceBand='short'
  function changeLanguage(){
    if(disposed)return
    const next=resolveLocale(current?current.language():preference())
    if(current?.locale===next)return
    const carry=current?.snapshot()
    if(carry===false)return
    current?.dispose()
    current=create(next,carry)
  }
  function create(locale,carry){
  function tx(key,count){
    if(locale!=='en'||!Object.hasOwn(translations,key))return key
    const form=count===1?'.one':'.other'
    return (typeof count==='number'&&translations[key+form])||translations[key]
  }
  const contextLabel=label=>label.split(' · ').map(tx).join(' · ')
  const icons=/*ICONS*/{}
  const style=/*STYLE*/""
  /*RING*/
  const faces=[]
  for (const [name,file,weight] of [['PowerTools Inter','inter','100 900'],['PowerTools Noto SC','noto','100 900']]){
    try{
      const src=fonts[file]
      if(!src)continue
      const buf=Uint8Array.from(atob(src.slice(src.indexOf(',')+1)),c=>c.charCodeAt(0))
      const font=new FontFace(name,buf,{weight,style:'normal',display:'swap'})
      document.fonts.add(font); faces.push(font)
      font.load().catch(()=>document.fonts.delete(font))
    }catch{}
  }
  const num=v=>typeof v==='number' && Number.isFinite(v) && v>=0
  const exact=n=>num(n)?Math.round(n).toLocaleString('en-US'):'—'
  const tiny=n=>!num(n)?'—':n>=1e6?(n/1e6).toFixed(2)+'M':n>=1000?(n/1000).toFixed(1)+'k':exact(n)
  const dec=n=>num(n)?n.toFixed(1):'—'
  const pct=n=>num(n)?dec(n)+'%':'—'
  function contextColor(p){
    if(!prefs.warn||!num(p))return ''
    // Keep one point for red even when the slider is set to 100%.
    const amber=Math.min(prefs.threshold,99)
    const green=amber-20,red=Math.min(100,Math.max(95,amber+5))
    const base=prefs.style==='gray'?'var(--sub)':'var(--health)'
    if(p<=green)return base
    if(p>=red)return 'var(--red)'
    if(p===amber)return 'var(--warn)'
    if(p<amber)return `color-mix(in oklab,${base},var(--warn) ${100*(p-green)/(amber-green)}%)`
    return `color-mix(in oklab,var(--warn),var(--red) ${100*(p-amber)/(red-amber)}%)`
  }
  const ms=n=>!num(n)?'—':n>=60000?Math.floor(n/60000)+` ${tx('分')} `+Math.floor(n/1000%60)+` ${tx('秒')}`:dec(n/1000)+` ${tx('秒')}`
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
  const clean=s=>String(s||'').replace(/^local:/,'').trim()
  const ico=n=>icons[n]||''
  // Use the same category colors even when the next request adds a tool.
  const inks=new Map(Object.entries({
    '消息':'#3276db','系统提示':'#e37632','系统工具':'#159989','技能':'#96887d',
    '子智能体':'#6e67e4','插件':'#935be0','MCP 工具':'#4d90ad','规则':'#a5779d',
    '记忆文件':'#bd8a4e','其他开销':'#858d9c','输入':'#3276db','输出（含推理）':'#159989'
  }))
  const textRow=(label,value)=>`<div class="row"><span>${esc(label)}</span><b class="truncate" title="${esc(value)}">${esc(value)}</b></div>`
  function meter(parts){
    if(!prefs.popoverCharts)return ''
    return '<div class="meter" aria-hidden="true">'+parts.filter(x=>num(x.tokens)&&x.tokens>0).map(x=>
      `<i style="--c:${x.color};--amt:${x.tokens}"></i>`).join('')+'</div>'
  }
  function slice(x,i,total){
    const items=x.children||[]
    const dot=prefs.popoverCharts?`<i class="dot" style="--c:${x.color}"></i>`:''
    const row=`<span class="name">${dot}<span class="key">${esc(x.label)}</span>${items.length?ico('caret-right'):''}</span>
      <span class="q" title="${exact(x.tokens)} Token">${tiny(x.tokens)}</span><span class="num">${pct(num(x.tokens)&&total>0?100*x.tokens/total:null)}</span>`
    if(!items.length)return '<div class="slice">'+row+'</div>'
    return `<details data-group="${esc(x.id??i)}"><summary>${row}</summary><div class="list">${items.map(y=>textRow(y.label,exact(y.tokens))).join('')}</div></details>`
  }
  function contextView(d,breakdown){
    const {p,w,last:l,used}=d,space=Math.max(0,w-used)
    const input=l.input_tokens,output=l.output_tokens
    const read=l.cached_input_tokens??l.input_tokens_details?.cached_tokens
    const cache=Number.isSafeInteger(read)&&num(read)&&num(input)&&read<=input?read:null
    const rich=breakdown?.total===used && breakdown.categories?.length>0
    const pending=breakdown===undefined
    let rows=rich?breakdown.categories:pending?[{label:'输入',tokens:used}]:[{label:'输入',tokens:input},{label:'输出（含推理）',tokens:output}]
    rows=rows.map(x=>({...x,id:x.label,label:tx(x.label),children:x.children?.map(y=>({...y,label:contextLabel(y.label)})),color:inks.get(x.label)||'#858d9c'}))
    rows.push({label:tx('剩余空间'),tokens:space,color:'var(--free)'})
    const items=pending?'<div class="context-placeholder" aria-hidden="true">'+
      '<i></i>'.repeat(7)+'</div>':rows.map((x,i)=>slice(x,i,w)).join('')
    const groups=[{label:tx('缓存复用'),tokens:cache,color:'#3276db'},{label:tx('本步新增输入'),tokens:cache===null?null:input-cache,color:'var(--fresh)'}]
    return `<div class="hero">
      <span title="${tx('剩余')} ${exact(space)} Token">${tx('已使用')} <strong style="color:${contextColor(p)||'inherit'}">${pct(p)}</strong></span>
      <span class="sub" title="${exact(used)} / ${exact(w)} Token">${tiny(used)} / ${tiny(w)}</span>
    </div>
    ${meter(rows)}
    <div class="context-list" role="group" aria-busy="${pending}" aria-label="${tx('占用明细')}" title="${rich?tx('分类估算 · 占窗口比例'):tx('占窗口比例')}">${items}</div>
    <div class="low" role="group" aria-label="${tx('输入缓存')}" title="${tx('输入缓存')} · ${exact(input)} Token">
      ${meter(groups)}${groups.map((x,i)=>slice(x,i,input)).join('')}
    </div>`
  }
  function graph(a){
    if(!a.length)return ''
    const max=Math.max(...a.map(e=>e.speed||0),1)
    const X=i=>a.length===1?150:4+i*292/(a.length-1)
    const Y=(e,k)=>70-63*(k==='cache'?e.cache/100:e.speed/max)
    const line=(k,color,dash='')=>{
      let path='',dots=''
      for(let i=0;i<a.length;i++){
        if(!num(a[i][k]))continue
        const x=X(i),y=Y(a[i],k),mid=(x+X(i-1))/2
        path+=num(a[i-1]?.[k])?`C${mid} ${Y(a[i-1],k)} ${mid} ${y} ${x} ${y} `:`M${x} ${y} `
        dots+=`<circle data-i="${i}" cx="${x}" cy="${y}" r="1.9" fill="${color}" stroke="#F6F7F8" stroke-width=".75"/>`
      }
      return `<path d="${path}" fill="none" stroke="${color}" stroke-width="${dash?1.4:2}" stroke-dasharray="${dash}" stroke-linecap="round"/>${dots}`
    }
    return `<svg class="plot" viewBox="0 0 300 77" role="slider" tabindex="0" aria-label="${tx('逐条查看正文速度和对应请求的缓存命中率')}" aria-valuemin="1" aria-valuemax="${a.length}">
      <path d="M4 8H296M4 39H296M4 70H296" stroke="#E3E6E8" stroke-width="1" fill="none" stroke-dasharray="3 4"/>
      <path class="mark" stroke="#B8C2BF" stroke-width="1" stroke-dasharray="2 2"/>
      ${line('cache','var(--health)','4 4')}${line('speed','var(--blue)')}
    </svg>`
  }
  function speedView(d,info,waiting){
    const body=info?.body,a=body?.series||[],s=a.at(-1)
    const currentSession=report?.sessions.find(v=>v.current)
    const chart=prefs.popoverCharts&&a.length?`<div class="graph" title="${tx('只统计已完成且有独立计时的正文。缓存命中率来自同一次请求。')}">
      ${graph(a)}
      <div class="legend"><span><i></i>${tx('正文速度')}</span><span><i class="cache"></i>${tx('缓存命中')}</span><span>${tx('近')} ${a.length} ${tx('条回复',a.length)}</span></div>
      <div class="micro"></div>
    </div>`:''
    const rate=n=>num(n)?dec(n)+' tok/s':'—'
    return `${info?textRow(s?tx('正文模型'):tx('实际模型'),(s?s.model:info.model)||'—')+textRow(tx('轮次 / 请求'),exact(info.turns)+' / '+exact(info.steps))+textRow(tx('累计 Token'),exact(info.total)):
      textRow(tx('本次输入'),exact(d.last.input_tokens))+textRow(tx('本次输出'),exact(d.last.output_tokens))}
    ${s?textRow(tx('正文均速'),rate(body.avg))+textRow(tx('正文峰值'),rate(body.peak))+
      (chart||textRow(tx('最近正文速度'),rate(s.speed))+textRow(tx('缓存命中'),pct(s.cache))):
      `<p class="sub">${tx('暂无可靠的正文样本')}</p>`}
    ${info?`<details class="more" data-group="more"><summary><span class="name">${tx('更多统计')} ${ico('caret-right')}</span></summary><div class="list">
        ${textRow(tx('正文样本'),exact(body?.count??0))}${num(body?.p95)?textRow(tx('正文速度 P95'),rate(body.p95)):''}
        ${textRow(tx('最近请求吞吐量'),rate(info.series?.at(-1)?.speed))}
        ${textRow(tx('平均请求吞吐量'),rate(info.avg))}${textRow(tx('峰值请求吞吐量'),rate(info.peak))}
        ${textRow(tx('累计输出'),exact(info.output))}${textRow(tx('其中推理'),exact(info.thought))}${textRow(tx('工具调用'),exact(info.calls))}${textRow(tx('上下文压缩'),exact(info.compact))}${textRow(tx('错误 / 重试'),exact(info.errors)+' / '+exact((info.retries||0)+(currentSession?.networkRetries||0)))}
        ${info.turnErrors?textRow(tx('仅回合失败'),exact(info.turnErrors)):''}${info.toolFailures?textRow(tx('工具失败'),exact(info.toolFailures)):''}${currentSession?.connections?textRow(tx('连接异常'),exact(currentSession.connections)):''}
      </div></details>
      <div class="timings">${textRow(tx('模型估时'),ms(info.elapsed))}${textRow(tx('工具用时'),ms(info.tools))}${textRow(tx('首 Token 延迟'),ms(info.ttft))}</div>`:`<p class="sub end">${ico('clock')}${waiting?tx('正在读取会话统计…'):tx('暂无用量数据')}</p>`}`
  }
  function bindPlot(panel,a){
    const svg=panel.querySelector('.plot')
    if(!svg)return
    let index=a.length-1
    function focus(i){
      index=Math.max(0,Math.min(a.length-1,i))
      const x=a.length===1?150:4+292*index/(a.length-1), e=a[index]
      svg.querySelector('.mark').setAttribute('d',`M${x} 4V73`)
      svg.querySelectorAll('circle').forEach(c=>c.setAttribute('r',Number(c.dataset.i)===index?3.8:1.9))
      svg.setAttribute('aria-valuenow',index+1)
      svg.setAttribute('aria-valuetext',dec(e.speed)+' tok/s, '+pct(e.cache))
      panel.querySelector('.micro').innerHTML=`<span>${tx('正文')} <b>${tiny(e.tokens)}</b></span><b>${dec(e.speed)} tok/s</b><span>${tx('命中')} <b>${pct(e.cache)}</b></span>`
    }
    svg.onpointermove=e=>{const r=svg.getBoundingClientRect();focus(Math.round(((e.clientX-r.left)*300/r.width-4)*(a.length-1)/292))}
    svg.onpointerleave=()=>focus(a.length-1)
    svg.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();e.stopPropagation();focus(index+(e.key==='ArrowLeft'?-1:1))}}
    focus(index)
  }
  /*SIDEBAR*/
  /*MOUNT*/
  /*ADAPTER*/
  }
  changeLanguage()
  return {
    get version(){return current.version},get uiRevision(){return current.uiRevision},
    probe(){changeLanguage();return current.probe()},
    receive:(...a)=>current.receive(...a),history:(...a)=>current.history(...a),
    pricing:(...a)=>current.pricing(...a),updates:(...a)=>current.updates(...a),
    detection:(...a)=>current.detection(...a),
    startup:info=>current.receiveStartup(info),
    dispose(){disposed=true;clearTimeout(startupTimer);current.dispose()}
  }
})
