const tabs={overview:tx('概览'),events:tx('请求事件'),errors:tx('错误事件'),quota:tx('额度'),prices:tx('价格'),settings:tx('设置')}
  const colors=['#4988de','#dda137','#37a681','#956ed1','#d57979','#60aaba','#747f99']
  const resetLabel=t=>locale==='en'?tx('重置')+' '+stamp(t):stamp(t)+' '+tx('重置')
  const metrics={total:locale==='en'?'Tokens':'Token',count:tx('请求'),cost:tx('费用')}
  const pad=n=>String(n).padStart(2,'0')
  const localDay=d=>[d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-')
  function stamp(t,full=false){
    const d=new Date(t)
    return localDay(d).slice(full?0:5).replaceAll('-','/')+' '+pad(d.getHours())+':'+pad(d.getMinutes())+(full?':'+pad(d.getSeconds()):'')
  }
  const displayCNY=()=>prefs.currency==='CNY'&&prefs.fx>0
  const currencyCode=()=>displayCNY()?'CNY':'USD'
  function money(n,unitPrice=false){
    if(!num(n))return '—'
    const yuan=displayCNY(),symbol=yuan?'¥':'$'
    if(yuan)n*=prefs.fx
    if(unitPrice)return symbol+Number(n.toPrecision(10))
    return n>0&&n<.0001?'< '+symbol+'0.0001':symbol+n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:n<1?4:2})
  }
  const amount=n=>!num(n)?'—':prefs.unit==='exact'?exact(n):prefs.unit==='zh'?
    (n>=1e8?(n/1e8).toFixed(2)+` ${tx('亿')}`:n>=1e4?(n/1e4).toFixed(2)+` ${tx('万')}`:exact(n)):n>=1e9?(n/1e9).toFixed(2)+'B':tiny(n).replace('k','K')
  const value=(k,n)=>k==='cost'?money(n):k==='count'?exact(n):amount(n)
  const empty=(title,hint='')=>`<div class="sheet blank">${ico('chart-bar')}<b>${title}</b>${hint?`<small>${hint}</small>`:''}</div>`
  const line=(title,extra='')=>`<div class="line"><b>${title}</b>${extra}</div>`
  const block=(title,body,extra='',cls='')=>`<section class="sheet box ${cls}">${line(title,extra)}${body}</section>`
  const table=(labels,rows,cls='')=>`<div class="sheet scroll-x"><table class="${cls}"><thead><tr>${labels.map(t=>`<th>${t}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`
  const button=(name,icon,action)=>`<button class="icon" type="button" aria-label="${name}" title="${name}" data-${action}>${ico(icon)}</button>`
  const ratio=(a,b)=>b>0&&num(a)?100*a/b:null
  const windowName=min=>min===10080?tx('周限额'):min%60===0?min/60+` ${tx('小时限额')}`:min+` ${tx('分钟限额')}`
  const usable=w=>!!w&&(!w.reset||w.reset>Date.now())
  const enabledSource=k=>k==='desktop'||prefs[k]===true
  const sourceOf=r=>r.model==='codex-auto-review'?'review':report.sessions[r.s].source||(report.sessions[r.s].cli?'cli':'desktop')
  const included=r=>enabledSource(sourceOf(r))
  // Keep the dashboard period independent of the open chat, including on a cached paint.
  function latestQuota(){
    if(!report?.quotas)return report?.quota
    let latest
    for(const [k,q] of Object.entries(report.quotas)){
      if(enabledSource(k)&&(!latest||q.t>latest.t))latest=q
    }
    return latest
  }
  const weekly=()=>latestQuota()?.windows.find(w=>w.min===10080&&w.reset&&usable(w)&&w.reset-604800000<=Date.now())
  const projectIds=new Map()
  const modelLabel=m=>m==='未知模型'?tx(m):m
  const projectLabel=s=>prefs.mask?`${tx('项目')} `+projectIds.get(s.project):s.project==='其他项目'?tx(s.project):s.project
  const today=new Date()
  let tab='overview',group='general',range='week',from=localDay(new Date(+today-6*864e5)),until=localDay(today)
  let reportId=0,report=null,failed=false,query='',model='',session='',sourceFilter='',result='',pageNo=0,heat='total',projectMetric='total'
  function bounds(){
    const end=Date.now(),d=new Date(end)
    const day=(delta=0)=>+new Date(d.getFullYear(),d.getMonth(),d.getDate()+delta)
    switch(range){
      case 'cycle':return [weekly()?.reset-604800000,end]
      case 'today':return [day(),end]
      case 'day':return [end-864e5,end]
      case 'yesterday':return [day(-1),day()-1]
      case 'week':return [day(-((d.getDay()+6)%7)),end]
      case 'month':return [+new Date(d.getFullYear(),d.getMonth(),1),end]
      case 'recent':return [day(-29),end]
      case 'custom':{
        const last=new Date(until+'T00:00:00')
        return [Date.parse(from+'T00:00:00'),Math.min(end,last.setDate(last.getDate()+1)-1)]
      }
      default:return [report.rows.at(-1)?.t??end,end]
    }
  }
  function rangeBar(){
    const choices={...periods}
    if(!weekly())delete choices.cycle
    if(!choices[range])range='week'
    const [a,b]=bounds()
    const dates=range==='custom'?`<input aria-label="${tx('起始日期')}" data-filter="from" type="date" value="${from}"><span>${tx('至')}</span><input aria-label="${tx('结束日期')}" data-filter="until" type="date" value="${until}">`:''
    const text=!(b>=a)?tx('请选择有效日期'):stamp(a)+' – '+(range==='yesterday'||range==='custom'?stamp(b):tx('现在'))
    return `<div class="actions period"><select aria-label="${tx('时间范围')}" data-filter="range">${choice(choices,range)}</select>${dates}<small>${text}${range==='cycle'?' · '+resetLabel(weekly().reset):''}</small></div>`
  }
  function filterRows([a,b]=bounds()){
    return report.rows.filter(r=>r.t>=a&&r.t<=b&&included(r))
  }
  function summarize(rows){
    let alerts=0,saved=0,count=0,error=0,retry=0,input=0,output=0,cached=0,known=0,priced=0,total=0,cost=0,elapsed=0,out=0,peak=null,ttft=0,first=0
    for(const r of rows){
      if(r.kind){if(r.kind==='retry')retry++;else error++;continue}
      if(r.alert)alerts++
      if(num(r.saved))saved+=r.saved
      count++;input+=r.input;output+=r.output;total+=r.total
      if(num(r.cached)){cached+=r.cached;known+=r.input}
      if(num(r.cost)){cost+=r.cost;priced++}
      if(r.ms&&r.output){out+=r.output;elapsed+=r.ms;peak=Math.max(peak||0,r.output*1000/r.ms)}
      if(num(r.ttft)){ttft+=r.ttft;first++}
    }
    return {alerts,saved,count,error,retry,input,output,cached,hit:ratio(cached,known),priced,total,cost:priced?cost:null,peak,avg:elapsed?1000*out/elapsed:null,first:first?ttft/first:null,ok:ratio(count,count+error)}
  }
  function grouped(rows,key){
    const map=new Map()
    for(const r of rows){
      const k=key(r)
      if(!map.has(k))map.set(k,[])
      map.get(k).push(r)
    }
    return Array.from(map,([name,list])=>({name,list,...summarize(list)})).sort((a,b)=>b.total-a.total)
  }
  function bins(rows,n,span){
    const [start,end]=span,step=Math.max(1,(end-start+1)/n)
    const groups=Array.from({length:n},()=>[])
    for(const r of rows)groups[Math.max(0,Math.min(n-1,Math.floor((r.t-start)/step)))].push(r)
    return groups.map((list,i)=>({time:start+i*step,...summarize(list)}))
  }
  function spark(list,k){
    const top=Math.max(1e-9,...list.map(r=>r[k]||0))
    const points=list.map((r,i)=>[i*300/(list.length-1),38-(r[k]||0)/top*34].join(',')).join(' ')
    return `<svg class="spark" aria-hidden="true" viewBox="0 0 300 42" preserveAspectRatio="none"><polygon points="0,42 ${points} 300,42" fill="currentColor" opacity=".08"/><polyline points="${points}" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" vector-effect="non-scaling-stroke" fill="none"/></svg>`
  }
  function summaryCards(rows,s,span){
    const series=bins(rows,36,span)
    const tile=(title,name,k,detail)=>`<div class="sheet tile"><div class="line"><span>${title}</span><i>${ico(name)}</i></div><strong title="${k==='cost'?money(s.cost):exact(s[k])}">${value(k,s[k])}</strong><div class="sub">${detail}</div>${k==='cost'&&!s.priced?`<button class="text-btn" data-go="prices">${tx('设置单价')} `+ico('arrow-right')+'</button>':spark(series,k)}</div>`
    return `<div class="tiles">${tile(tx('请求次数'),'arrows-left-right','count',`<span class="good">${exact(s.count)} ${tx('条用量',s.count)}</span>　<span class="${s.error?'bad':''}">${s.error} ${tx('错误',s.error)}</span><br>${s.retry} ${tx('次重试',s.retry)}${s.alerts?`　<button class="cache-alert" data-alerts>${s.alerts} ${tx('次缓存异常',s.alerts)}</button>`:''}`)}
      ${tile(tx('累计 Token'),'stack','total',`${amount(s.input)} ${tx('输入 /')} ${amount(s.output)} ${tx('输出').toLowerCase()}<br>${tx('缓存命中')} <b class="good">${pct(s.hit)}</b> · ${amount(s.cached)}`)}
      ${tile(tx('估算费用'),'receipt','cost',`${s.saved>0?`<span class="saving" title="${tx('单次均价')} ${money(s.cost/s.priced)} ${tx('· 缓存节省按已定价请求的缓存读取量 × 普通输入与缓存读取的单价差计算')}">${tx('缓存约省')} ${money(s.saved)}</span>`:s.priced?`${tx('单次均价')} `+money(s.cost/s.priced):tx('暂无匹配的模型单价')}<br>${tx('已定价')} ${exact(s.priced)} / ${exact(s.count)} ${tx('次请求',s.count)}`)}</div>`
  }
  function squares(list,k,health=false){
    const max=Math.max(1e-12,...list.map(v=>v[k]||0))
    return list.map(v=>{
      const ratio=health?v.ok==null?0:1:(v[k]||0)/max
      const color=health?(v.ok===100?'var(--green)':v.ok>0?'var(--warn)':'var(--red)'):'var(--blue)'
      const info=health?`${v.count} ${tx('条用量 ·',v.count)} ${v.error} ${tx('错误',v.error)}`:metrics[k]+' '+value(k,v[k])
      return `<i title="${stamp(v.time)} · ${info}" style="${ratio?`background:color-mix(in srgb,${color} ${Math.round(26+74*Math.sqrt(ratio))}%,var(--cell))`:''}"></i>`
    }).join('')
  }
  function heatmap(rows,span){
    const items=bins(rows,7*48,span)
    const labels=[0,12,24,36,47].map(i=>`<span>${stamp(items[i*7].time).slice(span[1]-span[0]<864e5?6:0,span[1]-span[0]<864e5?11:5)}</span>`).join('')
    return block(tx('用量热力图'),heat==='cost'&&!rows.some(r=>num(r.cost))?empty(tx('尚未定价'),tx('在「价格」里填写单价后可查看费用分布。')):
      `<div class="heat">${squares(items,heat)}</div><div class="axis">${labels}</div>`,segments(metrics,heat,'heat'))
  }
  function distribution(list,k,title){
    const top=list.filter(v=>v[k]>0).sort((a,b)=>b[k]-a[k])
    if(!top.length)return block(title,`<div class="blank">${ico('chart-donut')}${k==='cost'?`<button data-go="prices" class="text-btn">${tx('设置模型单价')}</button>`:tx('暂无数据')}</div>`)
    const sum=top.reduce((s,v)=>s+v[k],0)
    if(top.length>6)top.splice(5,Infinity,{name:tx('其他'), [k]:top.slice(5).reduce((s,v)=>s+v[k],0)})
    let offset=0
    const arcs=top.map((v,i)=>{
      const len=100*v[k]/sum
      const svg=`<circle cx="55" cy="55" r="48" pathLength="100" fill="none" stroke="${colors[i]}" stroke-width="9" stroke-dasharray="${len} ${100-len}" stroke-dashoffset="${-offset}"/>`
      offset+=len
      return svg
    }).join('')
    return block(title,`<div class="distribution"><div class="donut"><svg viewBox="0 0 110 110">${arcs}</svg><b>${value(k,sum)}</b><small>${k==='cost'?currencyCode():metrics[k]}</small></div><div class="parts">${top.map((v,i)=>`<div><i style="background:${colors[i]}"></i><span title="${esc(v.name)}">${esc(v.name)}</span><b>${value(k,v[k])}</b><small>${pct(ratio(v[k],sum))}</small></div>`).join('')}</div></div>`)
  }
  function quotaSummary(){
    if(!prefs.overviewQuota)return ''
    const q=latestQuota(),windows=q?.windows.filter(usable)
    if(!windows?.length)return `<small data-overview-quota>${tx('暂无有效额度快照，等待 Codex 上报。')}</small>`
    return `<div class="sheet quota-summary" data-overview-quota><div><b>${tx('剩余额度')}</b><small>${tx('本机最近上报 ·')} ${stamp(q.t)}</small></div>${windows.map(w=>
      `<div><div class="line"><span>${windowName(w.min)}</span><b>${pct(100-w.used)}</b></div><div class="bar"><i style="width:${100-w.used}%"></i></div><small>${w.reset?resetLabel(w.reset):tx('未上报重置时间')}</small></div>`).join('')}</div>`
  }
  function sourceSummary(sources){
    if(sources.length<2&&sources[0]?.name==='desktop')return ''
    return line(tx('用量来源'),`<small>${tx('点击来源查看请求事件')}</small>`)+table([tx('来源'),tx('请求次数'),'Token',tx('缓存命中'),tx('估算费用')],
      sources.map(v=>`<tr><td><button class="text-btn" data-source="${v.name}">${sourceNames[v.name]} ${ico('arrow-right')}</button></td><td>${exact(v.count)}</td><td>${amount(v.total)}</td><td>${pct(v.hit)}</td><td>${money(v.cost)}</td></tr>`).join(''),'sources')
  }
  function overview(){
    const bar=rangeBar(),span=bounds(),rows=filterRows(span)
    const models=grouped(rows,r=>modelLabel(r.model)),projects=grouped(rows,r=>projectLabel(report.sessions[r.s]))
    const sources=grouped(rows,sourceOf),primary=new Set()
    for(const r of rows)if(['desktop','cli'].includes(sourceOf(r)))primary.add(r.s)
    const scope=enabledCount()===extraSources.length?tx('全部会话'):tx('已选来源')
    const head=`<div class="line filters">${bar}<small data-scope title="${tx('按所选时间合计本机用量。主会话数不含子智能体和后台审核。')}">${scope} · ${primary.size} ${tx('个主会话 ·',primary.size)} ${projects.length} ${tx('个项目',projects.length)}</small></div>`+quotaSummary()
    if(!rows.length)return head+empty(tx('这个时间段没有用量'),tx('试试切换到「最近 30 天」或「全部时间」。'))
    const s=summarize(rows)
    const health=block(tx('模型健康时间线'),`<div class="tracks">${models.map(v=>`<div class="track"><span title="${esc(v.name)}">${esc(v.name)}</span><div class="strip">${squares(bins(v.list,30,span),'ok',true)}</div><b>${pct(v.ok)}</b></div>`).join('')}</div>`,`<small>${pct(s.ok)} ${tx('· 按已记录事件估算')}</small>`)
    const project=block(tx('项目用量统计'),`<div class="tracks">${projects.sort((a,b)=>b[projectMetric]-a[projectMetric]).map(v=>`<div class="project"><div class="line"><button class="text-btn" data-project="${esc(v.name)}">${ico('folder')}${esc(v.name)}</button><span>${value(projectMetric,v[projectMetric])}　<small>${pct(ratio(v[projectMetric],s[projectMetric]))}</small></span></div><div class="strip">${squares(bins(v.list,30,span),projectMetric)}</div></div>`).join('')}</div>`,segments(metrics,projectMetric,'project-metric'))
    const modelTable=table([tx('模型'),tx('请求次数'),'Token',tx('缓存命中'),tx('估算费用'),tx('平均首字'),tx('均速'),tx('峰值')],models.map(v=>`<tr><td>${esc(v.name)}</td><td>${exact(v.count)}</td><td>${amount(v.total)}</td><td>${pct(v.hit)}</td><td>${money(v.cost)}</td><td>${ms(v.first)}</td><td>${dec(v.avg)}</td><td>${dec(v.peak)}</td></tr>`).join(''))
    return head+summaryCards(rows,s,span)+heatmap(rows,span)+health+`<div class="pair">${distribution(models,'total',tx('Token 分布'))}${distribution(models,'cost',tx('费用分布'))}</div>`+project+
      sourceSummary(sources)+line(tx('模型数据'),`<small>${tx('速度单位为 tok/s')}</small>`)+modelTable+
      `<small class="note">${tx('每条去重的用量记录计为一次请求。错误只统计本地日志明确记录的事件。金额按当前单价估算，未定价项不计入。项目按工作目录末级名称合并。')}</small>`
  }

  const sessionLabel=s=>(s.current?`${tx('当前会话 ·')} `:'')+projectLabel(s)+' · '+(prefs.mask?`${tx('会话')} `+s.number:s.label)
  function eventsPage(){
    const filters=rangeBar()
    const drop=(name,label,items,v)=>`<select aria-label="${label}" data-filter="${name}"><option value="">${label}</option>${choice(items,v)}</select>`
    const available=report.rows.filter(included)
    const models=Object.fromEntries([...new Set(available.map(r=>r.model))].sort().map(m=>[m,modelLabel(m)]))
    const sources=Object.fromEntries([...new Set(available.map(sourceOf))].map(k=>[k,sourceNames[k]]))
    const ids=new Set(available.map(r=>r.s))
    const sessions=selected?{current:tx('当前会话')}:{}
    for(const i of ids){
      const s=report.sessions[i]
      if(!s.current)sessions[s.label]=sessionLabel(s)
    }
    if(!Object.hasOwn(sources,sourceFilter))sourceFilter=''
    if(!Object.hasOwn(models,model))model=''
    if(!Object.hasOwn(sessions,session))session=''
    return filters+`<div class="actions filters">${searchField(tx('搜索模型、项目或事件'),'events',query)}${drop('model',tx('全部模型'),models,model)}${drop('session',tx('全部会话'),sessions,session)}${drop('source',tx('全部来源'),sources,sourceFilter)}${tab==='events'?drop('result',tx('全部结果'),{usage:tx('用量记录'),error:tx('错误'),retry:tx('重试'),cache:tx('缓存异常')},result):''}</div><div data-results>${eventRows()}</div>`
  }
  function eventRows(){
    const errors=tab==='errors',q=query.toLowerCase().trim()
    const rows=filterRows().filter(r=>{
      const s=report.sessions[r.s]
      return (!errors||r.kind)&&(!model||r.model===model)&&(!session||(session==='current'?s.current:s.label===session))
        &&(!sourceFilter||sourceOf(r)===sourceFilter)&&(!result||(result==='cache'?!!r.alert:(r.kind||'usage')===result))
        &&(!q||[r.model,sessionLabel(s),stamp(r.t,true),tx(r.reason),tx(r.alert)].join(' ').toLowerCase().includes(q))
    })
    const n=rows.length,pages=Math.ceil(n/40)
    pageNo=Math.min(pageNo,Math.max(0,pages-1))
    if(!n)return empty(errors?tx('没有匹配的错误事件'):tx('没有匹配的请求事件'),errors?tx('仅显示本地日志中的错误与重试。'):tx('试试其他时间段或清除筛选。'))
    const titles=errors?[tx('时间'),tx('模型 / 会话'),tx('错误类型'),'']:[tx('时间'),tx('模型 / 会话'),tx('结果'),tx('速度 / 首字'),tx('输入'),tx('缓存读取'),tx('命中率'),tx('输出'),tx('费用')]
    return table(titles,rows.slice(pageNo*40,pageNo*40+40).map(r=>{
      const s=report.sessions[r.s]
      const first=`<td>${stamp(r.t,true)}</td><td title="${esc(sessionLabel(s))}">${esc(modelLabel(r.model))}<small>${esc(sessionLabel(s))}</small></td>`
      const label=r.kind==='retry'?tx('重试'):r.kind?tx('错误'):r.alert?`<span class="cache-alert" title="${tx('同一会话、同一模型，3 分钟内命中率从')} ${pct(r.previousHit)} ${tx('降至')} ${pct(ratio(r.cached,r.input))}${tx('。仅作提示。')}">${esc(tx(r.alert))}</span>`:tx('已记录')
      const speed=r.ms&&r.output?dec(r.output*1000/r.ms)+' tok/s':'—'
      const rest=errors?`<td>${esc(tx(r.reason))}</td><td>${button(tx('复制错误摘要'),'copy','copy="error"')}</td>`:
        `<td class="${r.kind?'bad':'good'}">${label}</td><td>${speed}<small>${ms(r.ttft)}</small></td><td>${amount(r.input)}</td><td>${amount(r.cached)}</td><td>${pct(ratio(r.cached,r.input))}</td><td>${amount(r.output)}</td><td>${money(r.cost)}</td>`
      return `<tr>${first}${rest}</tr>`
    }).join(''),'events')+`<div class="line pager"><small>${tx('共')} ${exact(n)} ${tx('条 ·',n)} ${errors?tx('已隐藏原始错误文本'):tx('首字耗时仅在每轮第一条记录显示')}</small><div class="actions"><button class="icon" data-page="-1" aria-label="${tx('上一页')}" ${pageNo?'':'disabled'}>${ico('caret-left')}</button>${pageNo+1} / ${pages}<button class="icon" data-page="1" aria-label="${tx('下一页')}" ${pageNo+1>=pages?'disabled':''}>${ico('caret-right')}</button></div></div>`
  }
  function quotaPage(){
    const q=report.quota
    if(!q)return empty(tx('暂无额度快照'),tx('等待 Codex 返回额度信息。不会向账号服务发起查询。'))
    return `<div class="line sheet plan"><b>${tx('订阅方案')}</b><span class="tag">${ico('check-circle')}${esc(q.plan||tx('未上报'))}</span></div>`+
      line(tx('Codex 额度'),`<small>${report.currentQuota?tx('当前会话'):tx('本机最近记录')} · ${stamp(q.t,true)}</small>`)+
      `<div class="pair">${q.windows.map(w=>{
        const left=100-w.used,valid=usable(w)
        const start=w.reset-w.min*60000
        const canEstimate=valid&&start>0&&start<=q.t
        const s=canEstimate?summarize(filterRows([start,q.t])):null
        const pace=canEstimate?100*(w.reset-q.t)/(w.min*60000):null
        const complete=s?.count&&!report.unreadable&&(!report.omitted||report.rows.at(-1)?.t<start)
        const project=complete&&w.used>=1&&w.used<=100&&report.currentQuota
        const estimate=project?amount(s.total*100/w.used)+' Token'+(s.priced===s.count?' · '+money(s.cost*100/w.used):''):''
        const marker=pace==null?'':`<span style="left:${pace}%" title="${tx('按时间均匀消耗，快照时应剩')} ${pct(pace)}"></span>`
        return block(windowName(w.min),`<strong>${valid?pct(left):tx('已过期')}</strong><div class="bar"><i style="width:${valid?left:0}%"></i>${marker}</div>
        <div class="line"><small>${valid?`${tx('已用')} `+pct(w.used):tx('等待新记录')}</small><small>${w.reset?resetLabel(w.reset):tx('未返回重置时间')}</small></div>
        ${s?`<div class="quota-meta">${ico('stack')}${tx('同期本机用量')} ${amount(s.total)} Token　${money(s.cost)}</div>`:''}
        ${estimate?`<div class="quota-meta projection" title="${tx('用快照周期内的本机用量除以已用比例。实际额度会随模型和请求变化。')}">${ico('gauge')}${tx('按当前用量估算满额约')} ${estimate}</div>`:''}`,`<span class="sub">${tx('剩余')}</span>`,'budget')
      }).join('')}</div><small class="note">${tx('竖线表示快照时按时间均匀消耗应剩的比例。当前会话上报已用至少 1% 且记录完整时，按本机同期用量估算满额，可能包含其他账号，仅供参考。')}</small>`
  }
  let requestSeq=Date.now(),reportOwner,queuedPaint=false
  function changeHistoryScope(){
    reportId=0
    if(!report)return
    // Never relabel the last conversation's quota or totals as the new one.
    report.sessions.forEach(s=>s.current=false)
    if(report.currentQuota)report.quota=null
    report.currentQuota=false
    report.version=null
  }
  function queueHistory(){
    if(!prefs.enabled||reportId)return
    failed=false
    reportOwner=selected
    reportId=++requestSeq
    if(!report)modal?.querySelector('[data-refresh]')?.setAttribute('aria-busy','true')
  }
  function repaintWhenIdle(){
    if(!modal?.open||tab==='settings'||editing)return
    if(picker||modal.getRootNode().activeElement?.matches('input[type=date]')){
      queuedPaint=true
      return
    }
    paint()
  }
  function receiveHistory(id,payload){
    if(!id||id!==reportId||reportOwner!==selected||!prefs.enabled)return
    reportId=0
    modal?.querySelector('[data-refresh]')?.removeAttribute('aria-busy')
    if(!payload){
      failed=true
      if(modal?.open&&!report)repaintWhenIdle()
      notice(report?tx('更新失败，继续显示上次统计'):tx('读取失败，请刷新重试'))
      return
    }
    if(payload.unchanged&&report?.version===payload.version){
      report.at=payload.at
      const refresh=modal?.querySelector('[data-refresh]')
      if(refresh)refresh.title=`${tx('刷新用量 ·')} `+stamp(report.at,true)
      return
    }
    if(payload.unchanged||payload.base&&(report?.version!==payload.base||payload.keep>report.rows.length)){
      if(report)report.version=null
      queueHistory()
      return
    }
    for(const row of payload.rows)row.cost=charge(row)
    if(payload.base)payload.rows=payload.rows.concat(report.rows.slice(-payload.keep))
    projectIds.clear()
    payload.sessions.forEach((s,i)=>{
      s.number=i+1
      if(!projectIds.has(s.project))projectIds.set(s.project,projectIds.size+1)
    })
    report=payload
    repaintWhenIdle()
  }
  function paint(reset=false){
    if(!modal?.open)return
    queuedPaint=false
    closePicker()
    const target=modal.querySelector('article')
    const scroll=reset?0:target.scrollTop
    const active=modal.getRootNode().activeElement
    const find=active?.dataset.find,caret=find?active.selectionStart:0
    for(const b of modal.querySelectorAll('nav button')){
      b.classList.toggle('selected',b.dataset.tab===tab)
      b.setAttribute('aria-current',b.dataset.tab===tab?'page':'false')
    }
    const refresh=modal.querySelector('[data-refresh]')
    refresh.disabled=tab==='settings'||tab==='prices'||!prefs.enabled
    refresh.title=report?`${tx('刷新用量 ·')} `+stamp(report.at,true):tx('刷新用量')
    let html
    if(tab==='settings')html=settingsPage()
    else if(!prefs.enabled)html=empty(tx('PowerTools 已暂停'),tx('在设置里重新启用即可。'))
    else if(!report)html=empty(failed?tx('无法读取本机日志'):tx('正在汇总本机用量'),failed?tx('请刷新重试'):tx('首次打开需要几秒钟'))
    else {
      const note=[report.unreadable?report.unreadable+` ${tx('份日志未能读取')}`:'',report.omitted?tx('仅显示最近 60,000 条记录'):''].filter(Boolean).join(' · ')
      html=(note?`<small class="bad">${note}</small>`:'')+({overview,events:eventsPage,errors:eventsPage,quota:quotaPage,prices:pricePage})[tab]()
    }
    target.innerHTML=`<div class="content">${html}</div>`
    enhanceMenus(target)
    if(find){
      const field=target.querySelector('[data-find]')
      field?.focus({preventScroll:true});field?.setSelectionRange(caret,caret)
    }
    target.scrollTop=scroll
  }
