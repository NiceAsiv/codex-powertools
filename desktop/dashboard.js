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
  const issueNames={error:tx('请求错误'),turn:tx('仅回合失败'),retry:tx('重试'),connection:tx('连接异常'),tool:tx('工具失败')}
  const requestRow=r=>!r.turnOnly&&r.kind!=='turn'&&r.kind!=='tool'&&r.kind!=='connection'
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
  const projectKey=s=>s.projectKey||s.project
  const projectLabel=s=>prefs.mask?`${tx('项目')} `+projectIds.get(projectKey(s)):
    (s.project==='其他项目'?tx(s.project):s.project)+(s.suffix||'')
  function indexProjects(sessions){
    projectIds.clear()
    const names=new Map()
    for(const [index,s] of sessions.entries()){
      s.number=index+1
      const key=projectKey(s)
      if(!projectIds.has(key))projectIds.set(key,projectIds.size+1)
      if(!names.has(s.project))names.set(s.project,new Map())
      const ids=names.get(s.project)
      if(!ids.has(key))ids.set(key,ids.size+1)
    }
    for(const s of sessions){
      const ids=names.get(s.project)
      s.suffix=ids.size>1?' · '+ids.get(projectKey(s)):''
    }
    if(!projectIds.has(projectFilter))projectFilter=''
  }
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
      default:{
        let start=Math.min(report.rows.at(-1)?.t??end,report.outcomes?.at(-1)?.t??end)
        if(!report.version)for(const list of [report.rows,report.outcomes||[]])for(const r of list)if(r.t<start)start=r.t
        return [start,end]
      }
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
    const rows=[]
    // Versioned index results are newest first. Unversioned previews can be unordered.
    for(const r of report.rows){
      if(report.version&&r.t<a)break
      if(r.t>=a&&r.t<=b&&included(r))rows.push(r)
    }
    return rows
  }
  function summarize(rows){
    let alerts=0,saved=0,count=0,error=0,retry=0,input=0,output=0,cached=0,known=0,priced=0,total=0,cost=0,elapsed=0,out=0,peak=null,ttft=0,first=0
    let cacheSamples=0,timed=0,pricedTokens=0
    for(const r of rows){
      if(r.kind){if(r.kind==='retry')retry++;else if(r.kind==='error'&&!r.turnOnly)error++;continue}
      if(r.alert)alerts++
      if(num(r.saved))saved+=r.saved
      count++;input+=r.input;output+=r.output;total+=r.total
      if(num(r.cached)&&r.cached<=r.input){cached+=r.cached;known+=r.input;cacheSamples++}
      if(num(r.cost)){cost+=r.cost;priced++;pricedTokens+=r.total}
      if(num(r.ms)&&r.ms>0&&r.output>0){out+=r.output;elapsed+=r.ms;peak=Math.max(peak||0,r.output*1000/r.ms);timed++}
      if(num(r.ttft)){ttft+=r.ttft;first++}
    }
    return {alerts,saved,count,error,retry,input,output,cached:cacheSamples?cached:null,cacheSamples,hit:ratio(cached,known),priced,pricedTokens,total,cost:priced?cost:null,peak,timed,avg:elapsed?1000*out/elapsed:null,firstSamples:first,first:first?ttft/first:null,ok:ratio(count,count+error)}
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
    return `<div class="tiles">${tile(tx('请求次数'),'arrows-left-right','count',`<span class="good">${exact(s.count)} ${tx('条用量',s.count)}</span>　<button data-issue="error" class="${s.error?'bad':''}">${exact(s.error)} ${tx('次请求错误',s.error)}</button><br><button data-issue="retry">${exact(s.retry)} ${tx('次重试',s.retry)}</button>${s.alerts?`　<button class="cache-alert" data-alerts>${s.alerts} ${tx('次缓存异常',s.alerts)}</button>`:''}`)}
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
  // A closed turn and a completed tool call are separate observations. Neither
  // can be inferred from usage counts or a missing error message.
  function outcomeCounts([start,end]){
    const turn={ok:0,total:0},tool={ok:0,total:0}
    for(const r of report.outcomes||[]){
      if(report.version&&r.t<start)break
      if(r.t<start||r.t>end||typeof r.ok!=='boolean'||!included(r))continue
      const group=r.kind==='turn'?turn:r.kind==='tool'?tool:null
      if(!group)continue
      const n=r.count??1
      group.total+=n
      if(r.ok)group.ok+=n
    }
    return {turn,tool}
  }
  const observedRate=p=>p>99.95&&p<100?'&gt;99.9%':p>0&&p<.05?'&lt;0.1%':pct(p)
  function incompleteIndex(){
    const i=report.integrity
    return !!(failed||report.pending||report.unreadable||report.omitted||i?.skipped||i?.malformed||i?.incomplete)
  }
  function integrityPanel(s,span){
    const {turn,tool}=outcomeCounts(span),i=report.integrity
    const gap=incompleteIndex()||report.networkAvailable===false
    const status=failed?tx('刷新失败，显示上次结果'):report.pending?tx('正在补充历史'):gap?tx('部分记录缺失'):!i?tx('待检查'):tx('索引已更新')
    const fraction=(a,b)=>b?exact(a)+' / '+exact(b):'—'
    const rate=(title,a,b)=>`<span class="result-rate"><small>${title}</small><b>${observedRate(ratio(a,b))}</b><small>${fraction(a,b)}</small></span>`
    const pair=(k,v)=>`<div><span>${k}</span><b>${v}</b></div>`
    const coverage=(title,a,b=s.count)=>pair(title,`${fraction(a,b)}${b?`　${observedRate(ratio(a,b))}`:''}`)
    const counter=(title,n)=>pair(title,exact(n))
    const opened=modal?.querySelector('[data-integrity]')?.open
    return `<details class="sheet integrity" data-integrity${opened?' open':''}><summary>
      <span class="index-state"><b>${tx('统计完整性')}</b><small class="${gap?'caution':''}">${status}</small></span>
      ${rate(tx('请求成功率（估算）'),s.count,s.count+s.error)}
      ${rate(tx('回合成功率'),turn.ok,turn.total)}
      ${rate(tx('工具成功率'),tool.ok,tool.total)}
      ${ico('caret-right')}</summary>
      <div class="integrity-body"><section><b>${tx('所选范围 · 用量覆盖')}</b>
        ${coverage(tx('已定价请求'),s.priced)}${coverage(tx('已定价 Token'),s.pricedTokens,s.total)}
        ${coverage(tx('缓存读取记录'),s.cacheSamples)}${coverage(tx('吞吐量计时'),s.timed)}${coverage(tx('首字计时'),s.firstSamples)}
        <small>${tx('请求按用量记录与请求错误估算，重试不计入。回合和工具只统计有明确结果的记录。分母为零时显示横线。')}</small>
      </section><section><b>${tx('本机索引 · 全部时间')}${report.at?`　<small>${stamp(report.at)}</small>`:''}</b>
        ${counter(tx('日志文件'),i?.files)}${counter(tx('压缩文件'),i?.compressed)}
        ${counter(tx('待处理'),report.pending)}${counter(tx('无法读取'),report.unreadable)}
        ${i?.incomplete?counter(tx('等待行写入完成'),i.incomplete):''}
        ${counter(tx('跳过的记录'),i?.skipped)}${counter(tx('格式异常'),i?.malformed)}
        ${pair(tx('超长记录已恢复'),fraction(i?.largeRecovered,i?.large))}
        ${counter(tx('已去重'),i?.duplicates)}${counter(tx('已排除计时'),i?.excludedTiming)}${counter(tx('其中计时异常'),i?.anomalies)}
        ${report.networkAvailable===false?`<small class="caution">${tx('未能读取连接日志，重试和连接异常可能不完整。')}</small>`:''}
      </section></div></details>`
  }
  function overview(){
    const bar=rangeBar(),span=bounds(),all=filterRows(span),rows=all.filter(requestRow)
    const counts={turn:0,tool:0,connection:0}
    for(const r of all){
      if(r.turnOnly||r.kind==='turn')counts.turn++
      else if(r.kind==='tool'||r.kind==='connection')counts[r.kind]++
    }
    const models=grouped(rows,r=>modelLabel(r.model)),projects=grouped(rows,r=>projectKey(report.sessions[r.s]))
    for(const item of projects)item.name=projectLabel(report.sessions[item.list[0].s])
    const sources=grouped(rows,sourceOf),primary=new Set()
    for(const r of rows)if(['desktop','cli'].includes(sourceOf(r)))primary.add(r.s)
    const scope=enabledCount()===extraSources.length?tx('全部会话'):tx('已选来源')
    const head=`<div class="line filters">${bar}<small data-scope title="${tx('按所选时间合计本机用量。主会话数不含子智能体和后台审核。')}">${scope} · ${primary.size} ${tx('个主会话 ·',primary.size)} ${projects.length} ${tx('个项目',projects.length)}</small></div>`+quotaSummary()
    const issues=Object.values(counts).some(Boolean)?`<div class="actions issue-links">${Object.entries(counts).map(([kind,n])=>
      n?`<button data-issue="${kind}"><b>${exact(n)}</b> ${issueNames[kind]}${ico('caret-right')}</button>`:''
    ).join('')}<small>${tx('单独统计，不计入模型成功率。')}</small></div>`:''
    const s=summarize(rows),integrity=integrityPanel(s,span)
    if(!rows.length)return head+integrity+issues+empty(tx('这个时间段没有用量'),tx('试试切换到「最近 30 天」或「全部时间」。'))
    const health=block(tx('模型健康时间线'),`<div class="tracks">${models.map(v=>`<div class="track"><span title="${esc(v.name)}">${esc(v.name)}</span><div class="strip">${squares(bins(v.list,30,span),'ok',true)}</div><b>${observedRate(v.ok)}</b></div>`).join('')}</div>`,`<small>${observedRate(s.ok)} ${tx('· 按已记录事件估算')}</small>`)
    const project=block(tx('项目用量统计'),`<div class="tracks">${projects.sort((a,b)=>b[projectMetric]-a[projectMetric]).map(v=>`<div class="project"><div class="line"><button class="text-btn" data-project="${esc(v.name)}">${ico('folder')}${esc(v.name)}</button><span>${value(projectMetric,v[projectMetric])}　<small>${pct(ratio(v[projectMetric],s[projectMetric]))}</small></span></div><div class="strip">${squares(bins(v.list,30,span),projectMetric)}</div></div>`).join('')}</div>`,segments(metrics,projectMetric,'project-metric'))
    const modelTable=table([tx('模型'),tx('请求次数'),'Token',tx('缓存命中'),tx('估算费用'),tx('平均首字'),tx('平均吞吐量'),tx('峰值吞吐量')],models.map(v=>`<tr><td>${esc(v.name)}</td><td>${exact(v.count)}</td><td>${amount(v.total)}</td><td>${pct(v.hit)}</td><td>${money(v.cost)}</td><td>${ms(v.first)}</td><td>${dec(v.avg)}</td><td>${dec(v.peak)}</td></tr>`).join(''))
    return head+summaryCards(rows,s,span)+integrity+issues+heatmap(rows,span)+health+`<div class="pair">${distribution(models,'total',tx('Token 分布'))}${distribution(models,'cost',tx('费用分布'))}</div>`+project+
      sourceSummary(sources)+line(tx('模型数据'),`<small>${tx('请求吞吐量 · tok/s')}</small>`)+modelTable+
      `<small class="note">${tx('每条去重的用量记录计为一次请求。错误只统计本地日志明确记录的事件。金额按当前单价估算，未定价项不计入。同名项目按工作目录区分。')}</small>`
  }

  const sessionLabel=s=>(s.current?`${tx('当前会话 ·')} `:'')+projectLabel(s)+' · '+(prefs.mask?`${tx('会话')} `+s.number:s.label)
  let issueView='grouped',projectFilter=''
  const issueKind=r=>r.turnOnly?'turn':r.kind
  // Input in newest-first order. A usage record breaks a retry chain even
  // when the search query or selected issue class hides that record.
  function groupIssues(all,issues){
    const visible=new Set(issues),chains=new Map(),groups=[]
    const gap=180000
    for(const r of all){
      const key=r.s+'|'+r.model
      if(!r.kind){chains.set(key,{response:r.t});continue}
      const last=chains.get(key)
      if(!visible.has(r)){chains.delete(key);continue}
      const kind=issueKind(r),network=kind==='retry'||kind==='connection'
      const category=network&&['连接中断','自动重试'].includes(r.reason)?'network':kind+'|'+r.reason+'|'+r.exit
      let g=last
      if(!g||g.category!==category||g.first-r.t>gap){
        const responded=network&&last?.response>r.t&&last.response-r.t<=gap
        g={row:r,first:r.t,category,responded,members:[],retries:0}
        chains.set(key,g)
        groups.push(g)
      }
      g.first=r.t
      g.members.push(r)
      if(kind==='retry')g.retries++
    }
    return groups
  }
  function issueSummary(g){
    if(!g)return ''
    const n=g.members.length
    const response=g.responded?tx('随后有用量记录'):g.retries?tx('未见后续用量'):''
    const label=n>1?exact(n)+' '+tx('条事件')+(g.retries?' · '+tx('重试')+' '+exact(g.retries):''):''
    const key=[report.sessions[g.row.s].label,g.first,g.row.model,g.category].join('|')
    const more=n>1?`<details data-chain="${esc(key)}"><summary>${label}</summary><div>${g.members.slice(0,10).map(x=>
      `<small>${stamp(x.t,true)} · ${issueNames[issueKind(x)]} · ${esc(tx(x.reason))}</small>`).join('')}
      ${n>10?`<small>${tx('仅列出最近 10 条，切换到明细查看全部。')}</small>`:''}</div></details>`:''
    return more+(response?`<small class="${g.responded?'good':''}" title="${tx('仅核对所选范围内，同会话、同模型在 3 分钟内是否出现用量记录。')}">${response}</small>`:'')
  }
  function eventsPage(){
    const filters=rangeBar()
    const drop=(name,label,items,v)=>`<select aria-label="${label}" data-filter="${name}"><option value="">${label}</option>${choice(items,v)}</select>`
    const available=report.rows.filter(r=>included(r)&&(tab==='errors'?r.kind:requestRow(r)))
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
    const missing=tab==='errors'&&report.networkAvailable===false?`<small>${tx('未能读取连接日志，重试和连接异常可能不完整。')}</small>`:''
    const project=projectFilter?`<button class="pill" data-clear-project>${esc(projectLabel(report.sessions.find(s=>projectKey(s)===projectFilter)))} ${ico('x')}</button>`:''
    return filters+`<div class="actions filters">${project}${searchField(tx('搜索模型、项目或事件'),'events',query)}${drop('model',tx('全部模型'),models,model)}${drop('session',tx('全部会话'),sessions,session)}${drop('source',tx('全部来源'),sources,sourceFilter)}${tab==='events'?drop('result',tx('全部结果'),{usage:tx('用量记录'),error:tx('错误'),retry:tx('重试'),cache:tx('缓存异常')},result):''}</div>${missing}<div data-results>${eventRows()}</div>`
  }
  function eventRows(){
    const errors=tab==='errors',q=query.toLowerCase().trim()
    const scoped=filterRows(),matches=scoped.filter(r=>{
      const s=report.sessions[r.s]
      return (!projectFilter||projectKey(s)===projectFilter)&&(errors?r.kind:requestRow(r))&&(!model||r.model===model)&&(!session||(session==='current'?s.current:s.label===session))
        &&(!sourceFilter||sourceOf(r)===sourceFilter)
        &&(!q||[modelLabel(r.model),sessionLabel(s),stamp(r.t,true),issueNames[issueKind(r)],tx(r.reason),tx(r.alert),r.exit].join(' ').toLowerCase().includes(q))
    })
    const rows=result?matches.filter(r=>result==='cache'?!!r.alert:(issueKind(r)||'usage')===result):matches
    const grouped=errors&&issueView==='grouped'
    if(grouped&&!report.version)scoped.sort((a,b)=>b.t-a.t)
    const groups=grouped?groupIssues(scoped,rows):null
    const kinds=errors?`<div class="actions issue-links">${Object.entries({'':tx('全部结果'),...issueNames}).map(([k,label])=>
      `<button data-issue="${k}" aria-pressed="${k===result}">${label} <b>${exact(k?matches.filter(r=>issueKind(r)===k).length:matches.length)}</b></button>`).join('')}
      ${segments({grouped:tx('自动归组'),detail:tx('明细')},issueView,'issue-view')}</div>`:''
    const n=groups?groups.length:rows.length,pages=Math.ceil(n/40)
    pageNo=Math.min(pageNo,Math.max(0,pages-1))
    if(!n)return kinds+empty(errors?tx('没有匹配的错误事件'):tx('没有匹配的请求事件'),tx('试试其他时间段或清除筛选。')+
      (errors?`<button class="pill" data-all-issues>${tx('查看全部时间并清除筛选')}</button>`:''))
    const titles=errors?[tx('时间'),tx('模型 / 会话'),tx('错误类型'),'']:[tx('时间'),tx('模型 / 会话'),tx('结果'),
      `<span title="${tx('正文 Token ÷ 正文生成时长。缺少独立计时或未完成时显示 —。')}">${tx('正文速度')}</span>`,
      `<span title="${tx('全部输出 Token ÷ 扣除已知工具耗时的请求间隔，含推理和等待。')}">${tx('吞吐量 / 首字')}</span>`,
      tx('输入'),tx('缓存读取'),tx('命中率'),tx('输出'),tx('费用')]
    const total=groups?exact(n)+' '+tx('组',n)+' · '+exact(rows.length):exact(n)
    return kinds+table(titles,(groups||rows).slice(pageNo*40,pageNo*40+40).map(item=>{
      const group=groups?item:null,r=group?group.row:item
      const s=report.sessions[r.s]
      const first=`<td>${stamp(r.t,true)}${group?.members.length>1?`<small>${tx('首次')} ${stamp(group.first,true)}</small>`:''}</td><td title="${esc(sessionLabel(s))}">${esc(modelLabel(r.model))}<small>${esc(sessionLabel(s))}</small></td>`
      const label=r.kind==='retry'?tx('重试'):r.kind?tx('错误'):r.alert?`<span class="cache-alert" title="${tx('同一会话、同一模型，3 分钟内命中率从')} ${pct(r.previousHit)} ${tx('降至')} ${pct(ratio(r.cached,r.input))}${tx('。仅作提示。')}">${esc(tx(r.alert))}</span>`:tx('已记录')
      const speed=r.ms&&r.output?dec(r.output*1000/r.ms)+' tok/s':'—'
      const bodyRate=r.bodyMs&&r.bodyTokens?`<span title="${exact(r.bodyTokens)} Token / ${exact(r.bodyMs)} ms">${dec(r.bodyTokens*1000/r.bodyMs)} tok/s</span>`:'—'
      const cached=num(r.cached)&&r.cached<=r.input?r.cached:null
      const status=r.kind==='error'?'bad':r.kind?'caution':'good'
      const reason=tx(r.reason)
      const rest=errors?`<td><span class="${status}">${issueNames[issueKind(r)]}</span>${reason!==issueNames[issueKind(r)]?`<small>${esc(reason)}${Number.isSafeInteger(r.exit)?' · '+tx('退出码')+' '+r.exit:''}</small>`:''}${issueSummary(group)}</td><td>${button(tx('复制错误摘要'),'copy','copy="error"')}</td>`:
        `<td class="${status}">${label}</td><td>${bodyRate}</td><td>${speed}<small>${ms(r.ttft)}</small></td><td>${amount(r.input)}</td><td>${amount(cached)}</td><td>${pct(ratio(cached,r.input))}</td><td>${amount(r.output)}</td><td>${costCell(r)}</td>`
      return `<tr>${first}${rest}</tr>`
    }).join(''),'events')+`<div class="line pager"><small>${tx('共')} ${total} ${tx('条 ·',rows.length)} ${errors?tx('已隐藏原始错误文本'):tx('首字耗时仅在每轮第一条记录显示')}</small><div class="actions"><button class="icon" data-page="-1" aria-label="${tx('上一页')}" ${pageNo?'':'disabled'}>${ico('caret-left')}</button>${pageNo+1} / ${pages}<button class="icon" data-page="1" aria-label="${tx('下一页')}" ${pageNo+1>=pages?'disabled':''}>${ico('caret-right')}</button></div></div>`
  }
  function quotaPage(){
    const q=report.quota
    if(!q)return empty(tx('暂无额度快照'),tx('等待 Codex 返回额度信息。不会向账号服务发起查询。'))
    const stale=failed||q.t>Date.now()||Object.values(report.quotas||{}).some(other=>other?.t>q.t)
    return `<div class="line sheet plan"><b>${tx('订阅方案')}</b><span class="tag">${ico('check-circle')}${esc(q.plan||tx('未上报'))}</span></div>`+
      line(tx('Codex 额度'),`<small>${report.currentQuota?tx('当前会话'):tx('本机最近记录')} · ${stamp(q.t,true)}</small>`)+
      `<div class="pair">${q.windows.map(w=>{
        const left=100-w.used,valid=usable(w)
        const start=w.reset-w.min*60000
        const inWindow=valid&&start>0&&start<=q.t&&q.t<w.reset&&q.t<=Date.now()
        const pace=inWindow?100*(w.reset-q.t)/(w.min*60000):null
        const rows=[]
        let partial=incompleteIndex()
        if(inWindow)for(const r of report.rows){
          if(report.version&&r.t<start)break
          if(r.kind||r.t<start||r.t>q.t)continue
          if(included(r))rows.push(r)
          else partial=true
        }
        const s=summarize(rows)
        const project=inWindow&&!partial&&!stale&&s.count>0&&w.used>=1&&w.used<=100&&report.currentQuota
        const estimate=project?amount(s.total*100/w.used)+' Token'+(s.priced===s.count?' · '+money(s.cost*100/w.used):''):''
        const reason=stale?tx('快照已过时，暂停估算'):partial?tx('本周期记录不全，暂停估算'):null
        const marker=pace==null?'':`<span style="left:${pace}%" title="${tx('按时间均匀消耗，快照时应剩')} ${pct(pace)}"></span>`
        return block(windowName(w.min),`<strong>${valid?pct(left):tx('已过期')}</strong><div class="bar"><i style="width:${valid?left:0}%"></i>${marker}</div>
        <div class="line"><small>${valid?`${tx('已用')} `+pct(w.used):tx('等待新记录')}</small><small>${w.reset?resetLabel(w.reset):tx('未返回重置时间')}</small></div>
        ${inWindow?`<div class="quota-meta">${ico('stack')}${tx('同期本机用量')} ${amount(s.count?s.total:null)} Token　${money(s.count===s.priced?s.cost:null)}</div>`:''}
        ${inWindow&&reason?`<small class="caution">${reason}</small>`:''}
        ${estimate?`<div class="quota-meta projection" title="${tx('用快照周期内的本机用量除以已用比例。实际额度会随模型和请求变化。')}">${ico('gauge')}${tx('按当前用量估算满额约')} ${estimate}</div>`:''}`,`<span class="sub">${tx('剩余')}</span>`,'budget')
      }).join('')}</div><small class="note">${tx('竖线表示快照时按时间均匀消耗应剩的比例。当前会话上报已用至少 1% 且记录完整时，按本机同期用量估算满额，可能包含其他账号，仅供参考。')}</small>`
  }
  let requestSeq=Date.now(),reportOwner,queuedPaint=false,historyTimer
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
    clearTimeout(historyTimer)
    failed=false
    reportOwner=selected
    reportId=++requestSeq
    if(!report)modal?.querySelector('[data-refresh]')?.setAttribute('aria-busy','true')
  }
  function repaintWhenIdle(){
    if(!modal?.open||tab==='settings'||(editing&&modal.querySelector('[data-prices]')))return
    if(picker||modal.getRootNode().activeElement?.matches('input[type=date]')){
      queuedPaint=true
      return
    }
    paint()
  }
  async function unpackHistory(id,{gzip,at,version}){
    let decoded
    try{
      const bytes=Uint8Array.fromBase64?Uint8Array.fromBase64(gzip):Uint8Array.from(atob(gzip),v=>v.charCodeAt(0))
      const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
      decoded=await new Response(stream).json()
      if(version){decoded.version=version;decoded.at=at}
    }catch{decoded=null}
    receiveHistory(id,decoded)
  }
  let decoding=0
  function receiveHistory(id,payload){
    if(!id||id!==reportId||reportOwner!==selected||!prefs.enabled)return
    if(payload?.gzip){
      if(decoding!==id){decoding=id;void unpackHistory(id,payload)}
      return
    }
    decoding=0
    reportId=0
    modal?.querySelector('[data-refresh]')?.removeAttribute('aria-busy')
    if(!payload){
      failed=true
      repaintWhenIdle()
      notice(report?tx('更新失败，继续显示上次统计'):tx('读取失败，请刷新重试'))
      return
    }
    if(modal?.open&&(payload.unchanged?report:payload)?.pending){
      historyTimer=setTimeout(()=>{
        if(modal?.open&&!document.hidden&&!['settings','prices'].includes(tab))queueHistory()
      },3000)
    }
    if(payload.unchanged&&report?.version===payload.version){
      report.at=payload.at
      // Sliding ranges and quota windows can expire without a new log entry.
      repaintWhenIdle()
      return
    }
    if(payload.unchanged||payload.base&&(report?.version!==payload.base||payload.keep>report.rows.length||
        payload.keepOutcomes>(report.outcomes?.length||0))){
      if(report)report.version=null
      queueHistory()
      return
    }
    for(const row of payload.rows)row.cost=charge(row)
    if(payload.base&&payload.keep)payload.rows=payload.rows.concat(report.rows.slice(-payload.keep))
    if(payload.base&&payload.keepOutcomes)payload.outcomes=payload.outcomes.concat(report.outcomes.slice(-payload.keepOutcomes))
    indexProjects(payload.sessions)
    report=payload
    if(!modal?.open)update()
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
      const note=[report.unreadable?report.unreadable+` ${tx('份日志未能读取')}`:'',report.omitted?tx('部分记录缺失'):''].filter(Boolean).join(' · ')
      const progress=report.pending&&tab!=='prices'?`<small data-indexing>${tx('正在补充历史会话，剩余')} ${exact(report.pending)}</small>`:''
      html=progress+(note?`<small class="bad">${note}</small>`:'')+({overview,events:eventsPage,errors:eventsPage,quota:quotaPage,prices:pricePage})[tab]()
    }
    const expanded=tab==='errors'&&!reset?new Set([...target.querySelectorAll('[data-chain][open]')].map(x=>x.dataset.chain)):null
    target.innerHTML=`<div class="content">${html}</div>`
    if(expanded?.size)for(const el of target.querySelectorAll('[data-chain]'))el.open=expanded.has(el.dataset.chain)
    enhanceMenus(target)
    if(tab==='settings')syncSettings()
    if(find){
      const field=target.querySelector('[data-find]')
      field?.focus({preventScroll:true});field?.setSelectionRange(caret,caret)
    }
    target.scrollTop=scroll
  }
