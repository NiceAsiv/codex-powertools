const standardUrl='https://developers.openai.com/api/docs/pricing'
  const officialKey='codex-powertools.openai.v2'
  const bundledRates=/*RATES*/{}
  const tierIds=['standard','fast','ultrafast','batch','flex']
  function tierLabels(){
    return {standard:tx('标准'),fast:tx('快速'),ultrafast:tx('超快速'),batch:tx('批处理'),flex:tx('弹性处理'),unknown:tx('未知档位')}
  }
  function validRates(p){
    const row=a=>Array.isArray(a)&&a.length===5&&a.every(x=>x===null||num(x)&&x<=1e7)&&num(a[0])&&num(a[1])
    const valid=(rates,min)=>rates&&Object.keys(rates).length>=min&&Object.values(rates).every(r=>row(r?.short)&&(!r.long||row(r.long)))
    return num(p?.checked)&&p.checked<=Date.now()+60000&&Number.isSafeInteger(p.limit)&&p.limit>=1000&&
      valid(p.rates,5)&&tierIds.slice(1).every(id=>valid(p.tiers?.[id],1))
  }
  const savedRates=stored(officialKey)
  let official=validRates(savedRates)&&savedRates.checked>=bundledRates.checked?savedRates:bundledRates
  let priceId=0,priceError=false,editing=false,manualRefresh=false
  let nextPricingCheck=official.checked+86400000
  // Keep existing overrides on Standard. An edit only replaces the selected tier.
  const rateKey=tier=>'codex-powertools.prices.v1'+(tier==='standard'?'':'.'+tier)
  const overrides=new Map()
  for(const tier of tierIds){
    const rows=new Map()
    for(const [m,p] of Object.entries(stored(rateKey(tier))??{})){
      if(Array.isArray(p)&&[4,5].includes(p.length)&&p.every(x=>x===null||num(x)&&x<=1e7))
        rows.set(m,p.length===4?[...p,null]:p)
    }
    overrides.set(tier,rows)
  }
  const catalog=tier=>tier==='standard'?official.rates:official.tiers?.[tier]
  function officialRate(m,tier){
    const rates=catalog(tier)
    return rates&&Object.hasOwn(rates,m)?rates[m]:null
  }
  const customRate=(m,tier)=>prefs.basis==='official'?null:overrides.get(tier)?.get(m)
  function writeCounts(r){
    const {written=0,w30=0,w12=0}=r
    if(r.invalidWrites||![written,w30,w12].every(num)||w30+w12>written)return null
    const assumed=written-w30-w12
    if(assumed&&prefs.writeTTL==='skip')return null
    return prefs.writeTTL==='12h'?[w30,w12+assumed]:[w30+assumed,w12]
  }
  // Table selectors are for comparison only. Reprice each request using
  // its own service tier and total input, including cache reads and writes.
  function charge(r,long=r.input>official.limit){
    r.saved=null
    if(r.kind||![r.input,r.output,r.cached].every(num))return null
    const writes=writeCounts(r)
    if(!writes||r.input<r.cached+writes[0]+writes[1])return null
    const tier=r.tier??'standard'
    const bands=officialRate(r.model,tier)
    const rate=customRate(r.model,tier)??(long&&bands?.long?bands.long:bands?.short)
    if(!rate)return null
    const counts=[r.input-r.cached-writes[0]-writes[1],r.output,r.cached,...writes]
    if(counts.some((n,i)=>n>0&&!num(rate[i])))return null
    if(r.cached>0&&num(rate[0])&&num(rate[2]))r.saved=r.cached*Math.max(0,rate[0]-rate[2])/1e6
    return counts.reduce((v,n,i)=>v+n*(rate[i]??0),0)/1e6
  }
  function costCell(r){
    if(r.kind)return '—'
    const tier=tierLabels()[r.tier??'standard']??tx('未知档位')
    const origin=r.tierSource==='request'?tx('请求记录'):r.tierSource==='session'?tx('会话设置'):tx('默认估算')
    const note=[origin+' · '+tier,tx('缓存读取')+' '+exact(r.cached)]
    const writes=writeCounts(r)
    if(r.written){
      if(writes)note.push(tx('写入 30 分钟')+' '+exact(writes[0]),tx('写入 12 小时')+' '+exact(writes[1]))
      else note.push(tx('缓存写入')+' '+exact(r.written))
      if(r.written>(r.w30??0)+(r.w12??0))note.push(tx('未记录写入时长'))
    }
    return `<span title="${esc(note.join('\n'))}">${money(r.cost)}<small>${tier}</small></span>`
  }
  function requestPricing(manual=false){
    if(!prefs.enabled||priceId)return
    priceId=Date.now()
    priceError=false;manualRefresh=manual
    if(manual)paint()
  }
  function repriceHistory(){
    for(const r of report?.rows||[])r.cost=charge(r)
    roundCache?.labels.clear()
    if(prefs.enabled&&prefs.footer)renderRounds()
  }
  function receivePricing(id,payload){
    if(id!==priceId||!id)return
    priceId=0
    priceError=!validRates(payload)
    nextPricingCheck=Date.now()+(priceError?3600000:86400000)
    if(!priceError){
      official=payload
      try{localStorage.setItem(officialKey,JSON.stringify(payload))}catch{}
      repriceHistory()
    }
    if(modal?.open&&!editing&&tab!=='settings'){
      if(tab==='prices'||!priceError)repaintWhenIdle()
      if(manualRefresh)notice(priceError?tx('更新失败，继续使用上次价格'):tx('已更新 OpenAI 官方单价'))
    }
    manualRefresh=false
  }
  function priceSelectors(labels){
    const {standard,fast,ultrafast,batch,flex}=labels
    const combined=priceTier==='batch'||priceTier==='flex'
    const group=(label,items,value,action)=>`<div class="price-choice" role="group" aria-label="${label}"><small>${label}</small>${segments(items,value,action)}</div>`
    return `<div class="price-options">
      ${group(tx('速度'),{standard,fast,ultrafast,batch:tx('批处理 / 弹性处理')},combined?'batch':priceTier,'tier')}
      ${combined?group(tx('处理方式'),{batch,flex},priceTier,'processing'):''}
      ${group(tx('上下文长度'),{short:tx('短'),long:tx('长')},priceBand,'band')}
    </div>`
  }
  function draftNotice(){
    const labels=tierLabels()
    return priceDrafts.size?tx('未保存的单价')+' · '+[...priceDrafts.keys()].map(k=>labels[k]).join(' / '):''
  }
  function editLabel(){
    if(!editing)return tx('自定义单价')
    return priceDrafts.has(priceTier)?tx('放弃本档修改'):tx('取消编辑')
  }
  function togglePriceEditor(){
    if(editing)priceDrafts.delete(priceTier)
    editing=!editing
    paint(true)
  }
  function rememberPrice(el){
    if(!editing)return
    el.setCustomValidity('')
    const {rate:m,column}=el.dataset
    const saved=overrides.get(priceTier).get(m)
    const draft=priceDrafts.get(priceTier)??new Map()
    const row=draft.get(m)??Array.from({length:5},(_,i)=>String(saved?.[i]??''))
    row[+column]=el.value
    if(row.every((v,i)=>v===String(saved?.[i]??'')))draft.delete(m)
    else draft.set(m,row)
    if(!!draft.size===priceDrafts.has(priceTier))return
    if(draft.size)priceDrafts.set(priceTier,draft)
    else priceDrafts.delete(priceTier)
    modal.querySelector('[data-drafts]').textContent=draftNotice()
    modal.querySelector('[data-edit-prices]').textContent=editLabel()
  }
  function pricePage(){
    const labels=tierLabels(),prices=overrides.get(priceTier),draft=priceDrafts.get(priceTier)
    const used=new Set(report.rows.filter(included).map(r=>r.model))
    const models=[...new Set([...used,...prices.keys(),...(draft?.keys()||[]),...Object.keys(catalog(priceTier))])]
    const local=m=>officialRate(m,priceTier)
    const rateFor=bands=>priceBand==='long'&&bands?.long?bands.long:bands?.short
    const head=`<div class="line filters"><div><b>${tx('每百万 Token 单价 (')}${editing?'USD':currencyCode()})</b><small class="sync-info ${priceError?'bad':''}">${priceError?tx('更新失败 · 保留上次价格'):'OpenAI'} · ${labels[priceTier]} · ${stamp(official.checked,true)}${!editing&&displayCNY()?' · 1 USD = '+prefs.fx+' CNY':''}</small>
      <small class="caution" data-drafts aria-live="polite">${draftNotice()}</small></div>
      <div class="actions">${!editing?`<button class="pill" data-reprice ${priceId?'disabled':''}>${ico('arrow-clockwise')}${priceId?tx('正在更新'):tx('重新拉取价格')}</button>`:''}
      <button class="pill" data-edit-prices>${editLabel()}</button></div></div>`
    const units=[tx('输入'),tx('输出'),tx('缓存读取'),tx('写入 30 分钟'),tx('写入 12 小时')]
    const priceTable=(rows,kind)=>`<div class="sheet scroll-x"><table class="${kind}">
      <thead><tr>${[tx('模型'),...units.slice(0,2)].map(k=>`<th scope="col" rowspan="2">${k}</th>`).join('')}
        <th scope="colgroup" colspan="3">${tx('提示词缓存')}</th>${kind==='official'?'<th rowspan="2"></th>':''}</tr>
        <tr>${units.slice(2).map(k=>`<th scope="col">${k}</th>`).join('')}</tr></thead>
      <tbody>${rows}</tbody></table></div>`
    if(editing){
      // Number inputs silently expose incomplete numbers such as "1e" as blanks.
      const editRow=m=>`<tr><td>${esc(modelLabel(m))}</td>${units.map((k,j)=>`<td data-unit="${k}"><input type="text" inputmode="decimal" autocomplete="off" aria-label="${esc(modelLabel(m))} ${k}" data-rate="${esc(m)}" data-column="${j}" value="${esc(draft?.get(m)?.[j]??prices.get(m)?.[j]??'')}" placeholder="${rateFor(local(m))?.[j]??'—'}"></td>`).join('')}</tr>`
      return head+priceSelectors(labels)+`<form data-prices>${priceTable(models.map(editRow).join(''),'rates')}
        <div class="line filters"><small>${prefs.basis==='official'?tx('当前仅按官方价估算。要应用自定义单价，请在「用量与费用」中更改费用估算口径。'):tx('自定义单价仅用于所选速度，长短上下文共用整行单价。')}${tx('留空整行恢复官方价，免费项填 0。')}</small><button class="primary" type="submit">${tx('保存单价')}</button></div></form>`
    }
    const rateRow=m=>{
      const bands=local(m),custom=customRate(m,priceTier)
      const rate=custom??rateFor(bands)
      const label=custom?tx('自定义'):!bands?tx('未公布'):bands.long?(priceBand==='long'?tx('长上下文'):tx('短上下文')):tx('统一单价')
      const link=bands?`<a href="${standardUrl}" target="_blank" rel="noopener noreferrer" aria-label="${tx('查看 OpenAI 官方价格')}" title="${tx('查看 OpenAI 官方价格')}">${ico('arrow-square-out')}</a>`:''
      return `<tr><td><b>${esc(modelLabel(m))}</b><small>${label}</small></td>${units.map((k,i)=>`<td data-unit="${k}">${money(rate?.[i],true)}</td>`).join('')}<td>${link}</td></tr>`
    }
    const ratesTable=list=>priceTable(list.map(rateRow).join(''),'official')
    const rest=models.filter(m=>!used.has(m)&&!prices.has(m))
    const active=models.filter(m=>used.has(m)||prices.has(m))
    const matches=[...used].filter(m=>local(m)).length
    const expanded=modal?.querySelector('details.catalog')?.open||!matches
    const fallback=prefs.writeTTL==='skip'?tx('未记录写入时长的请求不估价。'):prefs.writeTTL==='12h'?tx('写入时长缺失时按 12 小时估算。'):tx('写入时长缺失时按 30 分钟估算。')
    return head+priceSelectors(labels)+
      `<div class="line filters"><small>${tx('切换仅用于查价，历史费用按各请求的档位估算。')}</small><small>${tx('已匹配')} ${matches} / ${used.size} ${tx('个本机模型',used.size)}</small></div>`+
      (active.length?ratesTable(active):'')+
      (rest.length?`<details class="catalog" ${expanded?'open':''}><summary>${tx('其他官方模型 ·')} ${rest.length} ${ico('caret-down')}</summary>${ratesTable(rest)}</details>`:'')+
      `<small class="note">${tx('优先采用请求档位，其次为同模型的会话设置，缺失时按标准档估算。')} ${tx('单次输入含缓存，超过')} ${exact(official.limit)} ${tx('Token 时采用可用的长上下文单价。')} ${fallback} ${prefs.basis==='official'?tx('仅按 OpenAI 官方价估算。'):tx('自定义价格优先，刷新不会覆盖。')} ${tx('估算不含未定价请求、订阅与折扣。')}</small>`
  }
  function savePrices(form){
    const next=new Map()
    for(const el of form.querySelectorAll('[data-rate]')){
      const m=el.dataset.rate
      if(!el.value)continue
      const value=Number(el.value)
      if(!/^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(el.value)||!num(value)||value>1e7||
          value===0&&/[1-9]/.test(el.value.split(/e/i)[0])){
        el.setCustomValidity(tx('请输入 0 到 10,000,000 之间的单价，或留空。'))
        el.reportValidity()
        return
      }
      if(!next.has(m))next.set(m,[null,null,null,null,null])
      next.get(m)[+el.dataset.column]=value
    }
    try{localStorage.setItem(rateKey(priceTier),JSON.stringify(Object.fromEntries(next)))}catch{return notice(tx('未能保存单价'))}
    overrides.set(priceTier,next)
    priceDrafts.delete(priceTier)
    repriceHistory()
    editing=false
    paint(true)
    notice(tx('单价已保存'))
  }
