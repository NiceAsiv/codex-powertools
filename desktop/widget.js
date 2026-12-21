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
  const ms=n=>!num(n)?'—':n>=60000?Math.floor(n/60000)+` ${tx('分')} `+Math.floor(n/1000%60)+` ${tx('秒')}`:dec(n/1000)+` ${tx('秒')}`
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
  const clean=s=>String(s||'').replace(/^local:/,'').trim()
  const ico=n=>icons[n]||''
  const ink=['#255E42','#303436','#729585','#888F98','#53769A','#ABB4BB','#9C8C74','#C2C8C9','#7A8287','#A3A6A8']
  const textRow=(label,value)=>`<div class="row"><span>${esc(label)}</span><b class="truncate">${esc(value)}</b></div>`
  function meter(parts){
    return '<div class="meter">'+parts.filter(x=>num(x.tokens)&&x.tokens>0).map((x,i)=>
      `<i style="--c:${x.color||ink[i%ink.length]};--amt:${x.tokens}"></i>`).join('')+'</div>'
  }
  function slice(x,i,total){
    const items=x.children||[]
    const row=`<span class="name"><i class="dot" style="--c:${x.color||ink[i%ink.length]}"></i><span class="key">${esc(x.label)}</span>${items.length?ico('caret-right'):''}</span>
      <span class="q" title="${exact(x.tokens)} Token">${tiny(x.tokens)}</span><span class="num">${pct(total>0?100*x.tokens/total:null)}</span>`
    if(!items.length)return '<div class="slice">'+row+'</div>'
    return `<details data-group="${i}"><summary>${row}</summary><div class="list">${items.map(y=>textRow(y.label,exact(y.tokens))).join('')}</div></details>`
  }
  function contextView(d,breakdown,waiting){
    const {p,w,last:l,used}=d, space=Math.max(0,w-used)
    const input=l.input_tokens,cache=l.cached_input_tokens,output=l.output_tokens
    const rich=breakdown?.total===used && breakdown.categories?.length>0
    let rows=rich?breakdown.categories:[{label:tx('输入'),tokens:input},{label:tx('输出（含推理）'),tokens:output}]
    rows=rows.map((x,i)=>({...x,label:tx(x.label),children:x.children?.map(y=>({...y,label:contextLabel(y.label)})),color:ink[i%ink.length]}))
    rows.push({label:tx('剩余空间'),tokens:space,color:'#dfe3e5'})
    const groups=[{label:tx('缓存复用'),tokens:cache,color:'#255E42'},{label:tx('本步新增输入'),tokens:Math.max(0,input-cache),color:'#9ba4ac'}]
    return `<div class="card">
      <div class="spaced"><span class="card-head">${tx('已使用')}</span><span class="flag ${p>=75?'neutral':''}"><i></i>${p<75?tx('余量充裕'):p<90?tx('注意余量'):tx('接近上限')}</span></div>
      <div class="hero"><strong>${pct(p)}</strong><span class="sub" title="${exact(used)} / ${exact(w)} Token">${tiny(used)} / ${tiny(w)} Token</span></div>
      ${meter(rows)}
      <p class="caption">${tx('剩余')} ${exact(space)} Token</p>
    </div>
    <div class="spaced"><b>${tx('占用明细')}</b><small>${rich?tx('分类估算 · 占窗口比例'):waiting?tx('正在拆分…'):tx('占窗口比例')}</small></div>
    <div class="group" style="margin-top:8px">${rows.map((x,i)=>slice(x,i,w)).join('')}</div>
    <div class="rule"></div>
    <div class="low">
      <div class="spaced" style="margin-bottom:10px"><b>${tx('输入缓存')}</b><small>${tiny(input)} Token</small></div>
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
    return `<svg class="plot" viewBox="0 0 300 77" role="slider" tabindex="0" aria-label="${tx('逐次查看请求速度和缓存命中')}" aria-valuemin="1" aria-valuemax="${a.length}">
      <path d="M4 8H296M4 39H296M4 70H296" stroke="#E3E6E8" stroke-width="1" fill="none" stroke-dasharray="3 4"/>
      <path class="mark" stroke="#B8C2BF" stroke-width="1" stroke-dasharray="2 2"/>
      ${line('cache','#838d96','4 4')}${line('speed','#255E42')}
    </svg>`
  }
  function speedView(d,info,waiting){
    const a=info?.series||d.series, s=a.at(-1), rates=a.map(x=>x.speed).filter(num)
    const avg=info?.avg??(rates.length?rates.reduce((a,b)=>a+b)/rates.length:null)
    const peak=info?.peak??(rates.length?Math.max(...rates):null)
    const model=info?.model
    return `<div class="card graph">
      <div class="spaced"><span class="card-head">${tx('最近速度')}</span><span class="flag">${ico('pulse')} ${tx('近')} ${a.length} ${tx('次请求',a.length)}</span></div>
      <div class="hero"><strong>${dec(s?.speed)}</strong><span>tok/s</span><span class="sub">${tx('日志估算')}</span></div>
      ${graph(a)}
      <div class="legend"><span><i></i>${tx('生成速度')}</span><span><i class="cache"></i>${tx('缓存命中')}</span></div>
      <div class="micro"></div>
    </div>
    <div class="numbers" style="margin:16px 0">
      <div><small>${tx('平均 tok/s')}</small><strong>${dec(avg)}</strong></div>
      <div><small>${tx('峰值 tok/s')}</small><strong>${dec(peak)}</strong></div>
      <div><small>${tx('缓存命中')}</small><strong>${pct(s?.cache)}</strong></div>
    </div>
    <div class="rule"></div>
    ${info?textRow(tx('实际模型'),model||'—')+textRow(tx('轮次 / 请求'),exact(info.turns)+' / '+exact(info.steps))+textRow(tx('累计 Token'),exact(info.total)):
      textRow(tx('本次输入'),exact(d.last.input_tokens))+textRow(tx('本次输出'),exact(d.last.output_tokens))}
    ${info?`<div class="rule"></div>
      <div class="numbers">
        <div><small>${tx('模型估时')}</small><strong>${ms(info.elapsed)}</strong></div>
        <div><small>${tx('工具用时')}</small><strong>${ms(info.tools)}</strong></div>
        <div><small>${tx('首 Token 延迟')}</small><strong>${ms(info.ttft)}</strong></div>
      </div>
      <details class="more" data-group="more"><summary><span class="name">${tx('更多统计')} ${ico('caret-right')}</span></summary><div class="list">
        ${textRow(tx('累计输出'),exact(info.output))}${textRow(tx('其中推理'),exact(info.thought))}${textRow(tx('工具调用'),exact(info.calls))}${textRow(tx('上下文压缩'),exact(info.compact))}${textRow(tx('错误 / 重试'),exact(info.errors)+' / '+exact(info.retries))}
      </div></details>`:`<p class="sub end">${ico('clock')}${waiting?tx('正在读取会话统计…'):tx('仅显示近期记录，速度包含等待时间')}</p>`}`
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
      panel.querySelector('.micro').innerHTML=`<span>${tx('输出')} <b>${tiny(e.tokens)}</b></span><b>${dec(e.speed)} tok/s</b><span>${tx('命中')} <b>${pct(e.cache)}</b></span>`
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
    dispose(){disposed=true;current.dispose()}
  }
})
