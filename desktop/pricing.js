const standardUrl='https://developers.openai.com/api/docs/pricing'
  const officialKey='codex-powertools.openai.v1'
  const bundledRates=/*RATES*/{}
  function validRates(p){
    const row=a=>Array.isArray(a)&&a.length===5&&a.every(x=>x===null||num(x)&&x<=1e7)&&num(a[0])&&num(a[1])
    return num(p?.checked)&&p.checked<=Date.now()+60000&&Number.isSafeInteger(p.limit)&&p.limit>=1000&&
      p.rates&&Object.keys(p.rates).length>=5&&Object.values(p.rates).every(r=>row(r?.short)&&(!r.long||row(r.long)))
  }
  const savedRates=stored(officialKey)
  let official=validRates(savedRates)&&savedRates.checked>=bundledRates.checked?savedRates:bundledRates
  let priceId=0,priceError=false,editing=false,manualRefresh=false,priceBand='short'
  let nextPricingCheck=official.checked+86400000
  const rateKey='codex-powertools.prices.v1'
  const priceKeys=['input','output','cached','written']
  const prices=new Map()
  for(const [m,p] of Object.entries(stored(rateKey)??{})){
    if(Array.isArray(p)&&p.length===4&&p.every(x=>x===null||num(x)&&x<=1e7))prices.set(m,p)
  }
  const officialRate=m=>Object.hasOwn(official.rates,m)?official.rates[m]:null
  const customRate=m=>prefs.basis==='official'?null:prices.get(m)
  function charge(r,long=r.input>official.limit){
    r.saved=null
    if(r.kind||!num(r.cached)||r.input<r.cached+(r.written??0))return null
    const bands=officialRate(r.model)
    const rate=customRate(r.model)??(long&&bands?.long?bands.long:bands?.short)
    if(!rate)return null
    const counts=[r.input-r.cached-(r.written??0),r.output,r.cached,r.written??0]
    if(counts.some((n,i)=>n>0&&!num(rate[i])))return null
    if(r.cached>0&&num(rate[0])&&num(rate[2]))r.saved=r.cached*Math.max(0,rate[0]-rate[2])/1e6
    return counts.reduce((v,n,i)=>v+n*(rate[i]??0),0)/1e6
  }
  function requestPricing(manual=false){
    if(!prefs.enabled||priceId)return
    priceId=Date.now()
    priceError=false;manualRefresh=manual
    if(manual)paint()
  }
  function receivePricing(id,payload){
    if(id!==priceId||!id)return
    priceId=0
    priceError=!validRates(payload)
    nextPricingCheck=Date.now()+(priceError?3600000:86400000)
    if(!priceError){
      official=payload
      roundCache=null
      try{localStorage.setItem(officialKey,JSON.stringify(payload))}catch{}
      for(const r of report?.rows||[])r.cost=charge(r)
    }
    if(modal?.open&&!editing&&tab!=='settings'){
      if(tab==='prices'||!priceError)repaintWhenIdle()
      if(manualRefresh)notice(priceError?tx('更新失败，继续使用上次价格'):tx('已更新 OpenAI 官方单价'))
    }
    manualRefresh=false
  }
  function pricePage(){
    const used=new Set(report.rows.filter(included).map(r=>r.model))
    const models=[...new Set([...used,...prices.keys(),...Object.keys(official.rates)])]
    const head=`<div class="line filters"><div><b>${tx('每百万 Token 单价 (')}${editing?'USD':currencyCode()})</b><small class="sync-info ${priceError?'bad':''}">${priceError?tx('更新失败 · 保留上次价格'):'OpenAI · Standard'} · ${stamp(official.checked,true)}${!editing&&displayCNY()?' · 1 USD = '+prefs.fx+' CNY':''}</small></div>
      <div class="actions">${!editing?`<button class="pill" data-reprice ${priceId?'disabled':''}>${ico('arrow-clockwise')}${priceId?tx('正在更新'):tx('重新拉取价格')}</button>`:''}
      <button class="pill" data-edit-prices>${editing?tx('取消编辑'):tx('自定义单价')}</button></div></div>`
    if(editing){
      return head+`<form data-prices>${table([tx('模型'),tx('输入'),tx('输出'),tx('缓存读取'),tx('缓存写入')],models.map(m=>`<tr><td>${esc(modelLabel(m))}</td>${priceKeys.map((k,j)=>`<td><input type="number" aria-label="${esc(modelLabel(m))} ${k}" min="0" max="10000000" step="any" data-rate="${esc(m)}" data-column="${j}" value="${prices.get(m)?.[j]??''}" placeholder="${officialRate(m)?.short[j]??'—'}"></td>`).join('')}</tr>`).join(''),'rates')}
        <div class="line filters"><small>${prefs.basis==='official'?tx('当前仅按官方价估算。要应用自定义单价，请在统计与增强中更改费用估算口径。'):tx('按整行自定义价格计费。')}${tx('留空整行恢复官方价，免费项填 0。')}</small><button class="primary" type="submit">${tx('保存单价')}</button></div></form>`
    }
    const write=v=>money(v,true)
    const rateRow=m=>{
      const bands=officialRate(m),custom=customRate(m)
      const rate=custom??(priceBand==='long'&&bands?.long?bands.long:bands?.short)
      const label=custom?tx('自定义'):!bands?tx('未公布'):bands.long?(priceBand==='long'?tx('长上下文'):tx('标准上下文')):tx('统一单价')
      const link=bands?`<a href="${standardUrl}" target="_blank" rel="noopener noreferrer" aria-label="${tx('查看 OpenAI 官方价格')}" title="${tx('查看 OpenAI 官方价格')}">${ico('arrow-square-out')}</a>`:''
      return `<tr><td><b>${esc(modelLabel(m))}</b><small>${label}</small></td>${[0,1,2,3,4].map(i=>`<td>${write(rate?.[i])}</td>`).join('')}<td>${link}</td></tr>`
    }
    const columns=[tx('模型'),tx('输入'),tx('输出'),tx('缓存读取'),tx('写入 30 分钟'),tx('写入 12 小时'),'']
    const rest=models.filter(m=>!used.has(m)&&!prices.has(m))
    const active=models.filter(m=>used.has(m)||prices.has(m))
    return head+`<div class="line filters"><small>${tx('已匹配')} ${[...used].filter(m=>!!officialRate(m)).length} / ${used.size} ${tx('个本机模型',used.size)}</small>${segments({short:tx('标准上下文'),long:tx('长上下文')},priceBand,'band')}</div>`+
      (active.length?table(columns,active.map(rateRow).join(''),'official'):'')+
      `<small class="note">${tx('按单次输入自动选价，超过')} ${exact(official.limit)} ${tx('Token 时采用可用的长上下文单价。缓存写入按 30 分钟估算。')}${prefs.basis==='official'?tx('仅按 OpenAI 官方价估算。'):tx('自定义价格优先，刷新不会覆盖。')}${tx('未定价的请求不计入费用。估算不含订阅、加速与折扣。')}</small>`+
      (rest.length?`<details class="catalog" ${!active.length?'open':''}><summary>${tx('其他官方模型 ·')} ${rest.length} ${ico('caret-down')}</summary>${table(columns,rest.map(rateRow).join(''),'official')}</details>`:'')
  }
  function savePrices(form){
    const next=new Map()
    for(const el of form.querySelectorAll('[data-rate]')){
      const m=el.dataset.rate
      if(!el.value)continue
      if(!next.has(m))next.set(m,[null,null,null,null])
      next.get(m)[+el.dataset.column]=el.valueAsNumber
    }
    try{localStorage.setItem(rateKey,JSON.stringify(Object.fromEntries(next)))}catch{return notice(tx('未能保存单价'))}
    prices.clear()
    roundCache=null
    next.forEach((v,k)=>prices.set(k,v))
    for(const r of report.rows)r.cost=charge(r)
    editing=false
    paint(true)
    notice(tx('单价已保存'))
  }
