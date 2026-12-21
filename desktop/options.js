const key='codex-powertools.display.v1'
  const periods={cycle:'本轮周限额内用量',today:'今天',day:'最近 24 小时',yesterday:'昨天',week:'本周',month:'本月',recent:'最近 30 天',all:'全部时间',custom:'自定义'}
  const sourceNames={desktop:'主会话',cli:'Codex CLI',agent:'子智能体',review:'后台审核'}
  const extraSources=['cli','agent','review']
  const enabledCount=()=>extraSources.filter(k=>prefs[k]).length
  const palettes=['#3176dc','#657791','#36836a','#aa7031','#825eb6','#c05a7e']
  const settingsGroups={general:'常规与外观',motion:'动效与侧栏',stats:'统计与增强',chat:'对话工具',system:'系统与维护'}
  // Whitelist settings for initial load, import and per-group reset.
  const options={
    enabled:['general',true,'启用 PowerTools','暂停增强时保留侧栏入口和已有配置。'],
    theme:['general','auto','面板主题','跟随 Codex，或单独选择深浅外观。',{auto:'跟随客户端',light:'浅色',dark:'深色'}],
    compact:['general',false,'紧凑排版','收紧对话正文的段落间距，保留代码块字号。'],
    font:['general','bundled','面板字体','仅作用于 PowerTools。',{bundled:'Inter + Noto Sans SC',system:'系统字体'}],
    bubble:['general',false,'用户消息气泡着色','为你发出的消息添加底色和细边框。'],
    tint:['general',palettes[0],'气泡颜色','选择预设或自定义颜色。','color'],
    blend:['general',18,'混合强度','调整消息底色浓度。',[5,50]],
    quick:['motion',false,'标题栏快捷入口','侧栏收起时也能直接打开概览。'],
    glow:['motion',false,'工作时输入框流光','仅在生成时显示，跟随系统减少动态效果偏好。'],
    halo:['motion','off','输入框额度光环','沿边框显示剩余额度。自动模式取剩余比例最低的有效窗口。',{off:'关闭',auto:'自动',hour:'5 小时',week:'周限额'}],
    dates:['motion',false,'侧栏会话日期','在支持的本地会话旁标记创建日期。'],
    hover:['motion',true,'悬停查看明细','关闭后仍可单击固定明细卡片。'],
    cli:['stats',true,'合并 Codex CLI 用量','计入本机标记为 CLI 的独立会话。'],
    agent:['stats',true,'合并子智能体用量','计入单独记录的子任务，主会话数保持不变。'],
    review:['stats',true,'合并后台审核用量','计入明确标记的权限审核和 codex-auto-review 请求。'],
    range:['stats','cycle','默认时间范围','下次打开面板时应用。没有有效的周额度快照时显示本周。',Object.fromEntries(Object.entries(periods).filter(([k])=>k!=='custom'))],
    overviewQuota:['stats',false,'概览显示账号额度','在概览上方显示最近上报的剩余额度和重置时间。'],
    mask:['stats',false,'隐藏项目名称','用编号代替统计面板、搜索和错误摘要里的项目名与会话标识。'],
    unit:['stats','short','Token 计数单位','用于用量概览和事件列表。',{short:'K / M / B',zh:'万 / 亿',exact:'完整数字'}],
    basis:['stats','custom','费用估算口径','切换后重新估算历史费用，保留已保存的自定义单价。',{custom:'自定义优先',official:'仅 OpenAI 官方价'}],
    currency:['stats','USD','费用显示币种','仅换算面板显示金额，自定义单价始终以美元填写。',{USD:'USD ($)',CNY:'CNY (¥)'}],
    fx:['stats',0,'美元兑人民币汇率','输入 1 美元折合的人民币金额。留空时仍显示美元。','rate'],
    context:['stats',true,'上下文圆环','显示当前对话占用的窗口比例。'],
    speed:['stats',true,'速度与统计','按相邻请求间隔估算生成速度。'],
    style:['stats','normal','底栏指标样式','设置圆环、速度和额度指示器的配色。',{normal:'语义彩色',gray:'静谧灰'}],
    iconsOnly:['stats',false,'仅显示图标','隐藏输入框底栏的数字，悬停或点击图标查看明细。'],
    quota:['stats','off','输入框额度指示器','显示剩余比例。未上报或已过期的窗口自动隐藏。',{off:'关闭',auto:'自动',hour:'5 小时',week:'周限额',both:'双环'}],
    warn:['stats',true,'上下文提醒','占用达到阈值时圆环变为琥珀色。'],
    threshold:['stats',80,'提醒阈值','仅改变颜色，不触发压缩。',[50,100]],
    duration:['stats',false,'每轮用时','在已完成的回复下方显示耗时。'],
    footer:['stats',false,'每轮底栏统计','显示模型、请求数、Token 和缓存命中率。整轮可定价时显示估算费用。'],
    outline:['chat',true,'对话目录','从圆环或速度卡片打开提问和已加载的回答标题。'],
    session:['chat',true,'会话快捷操作','复制当前会话 ID 或终端续聊命令。'],
    follow:['chat',false,'平滑跳转','从目录定位回答时平滑滚动。'],
    refresh:['system',false,'自动刷新用量','打开统计页时每分钟更新一次，关闭后停止。']
  }
  function parseOptions(input={}){
    if(input?.style==='icons')input={...input,style:'normal',iconsOnly:true}
    return Object.fromEntries(Object.entries(options).map(([id,[,fallback,,,choices]])=>{
      const v=input?.[id]
      const valid=choices==='color'?/^#[0-9a-f]{6}$/i.test(v)&&typeof v==='string':
        choices==='rate'?Number.isFinite(v)&&v>=0.0001&&v<=10000:
        Array.isArray(choices)?Number.isInteger(v)&&v>=choices[0]&&v<=choices[1]:
        choices?typeof v==='string'&&Object.hasOwn(choices,v):typeof v==='boolean'
      return [id,valid?v:fallback]
    }))
  }
  function stored(k){
    try{return JSON.parse(localStorage.getItem(k)||'{}')}catch{return {}}
  }
  let prefs=parseOptions(stored(key)),extraStyle,quick,datesOn=false
  let appliedBasis=prefs.basis
  const views=new Set()
  function savePrefs(){
    if(appliedBasis!==prefs.basis){
      appliedBasis=prefs.basis
      for(const row of report?.rows||[])row.cost=charge(row)
    }
    try{localStorage.setItem(key,JSON.stringify(prefs))}catch{notice('此窗口未允许本地保存')}
    for(const view of views)view.display()
    applyExtras(true)
    positionDashboard()
    if(!prefs.enabled){reportId=priceId=0;report=null}
    else if(!report)queueHistory()
  }
  function clearDates(){
    document.querySelectorAll('[data-pt-date]').forEach(e=>e.removeAttribute('data-pt-date'))
    datesOn=false
  }
  let hasRounds=false,roundCache
  function clearRounds(){
    roundCache=null
    document.querySelectorAll('[data-pt-round]').forEach(n=>n.removeAttribute('data-pt-round'))
    hasRounds=false
  }
  function roundLabels(row){
    const labels=[]
    if(prefs.duration)labels.push('用时 '+ms(row.duration))
    if(prefs.footer&&row.requests){
      const parts=row.parts||[]
      const names=[...new Set(parts.map(p=>p.model).filter(Boolean))]
      if(names.length)labels.push(names.length>1?names[0]+' 等 '+names.length+' 个模型':names[0])
      labels.push(row.requests+' 次请求',amount(row.input+row.output)+' Token','输出 '+amount(row.output))
      if(row.input&&!row.incomplete)labels.push('缓存 '+pct(100*row.cached/row.input))
      if(parts.length&&!row.incomplete){
        const costs=parts.map(p=>charge(p,p.long))
        if(costs.every(num))labels.push('约 '+money(costs.reduce((a,b)=>a+b,0)))
      }
    }
    return labels.join('  ·  ')
  }
  function renderRounds(){
    const rows=detail.speed?.rounds
    if(!rows?.length||!prefs.duration&&!prefs.footer){if(hasRounds)clearRounds();return}
    if(roundCache?.rows!==rows)roundCache={rows,byId:new Map(rows.map(r=>[r.key,r])),labels:new Map()}
    const {byId,labels}=roundCache
    for(const el of document.querySelectorAll('[data-content-search-turn-key]')){
      const k=el.dataset.contentSearchTurnKey.match(/[a-f\d]{8}-(?:[a-f\d]{4}-){3}([a-f\d]{12})/i)?.[1]
      const row=byId.get(k)
      if(!row){el.removeAttribute('data-pt-round');continue}
      if(!labels.has(k))labels.set(k,roundLabels(row))
      const label=labels.get(k)
      if(el.dataset.ptRound!==label)el.dataset.ptRound=label
      hasRounds=true
    }
  }
  function removeExtras(){extraStyle?.remove();quick?.remove();if(datesOn)clearDates();if(hasRounds)clearRounds()}
  function applyExtras(force=false){
    if(force)roundCache=null
    if(!prefs.enabled){removeExtras();return}
    if(force||!extraStyle?.isConnected){
      if(!extraStyle)extraStyle=document.createElement('style')
      const scope='[data-thread-user-message-navigation-content]'
      const rules=[]
      if(prefs.duration||prefs.footer)rules.push('[data-pt-round]:not([data-pt-round=""])::after{content:attr(data-pt-round);display:block;padding:4px 0 10px;font:400 12px/16px "PowerTools Inter","PowerTools Noto SC",sans-serif;opacity:.68;pointer-events:none}')
      if(prefs.bubble)rules.push(`${scope} [data-user-message-bubble], [data-message-author-role="user"] [data-user-message-bubble]{background-color:color-mix(in srgb, ${prefs.tint} ${prefs.blend}%,transparent)!important;box-shadow:inset 0 0 0 1px color-mix(in srgb,${prefs.tint} 34%,transparent)!important}`)
      if(prefs.compact)rules.push(`${scope} :is(p,ul,ol):not(pre *){margin-block:.36em!important;line-height:1.48!important}`)
      if(prefs.glow)rules.push(`@keyframes ptRunning{50%{box-shadow:0 0 0 2px ${prefs.tint}aa,0 0 10px ${prefs.tint}38}}
        [data-codex-composer-root]:has(:is([data-composer-navigation-target="stop"],button[aria-label^="停止"],button[aria-label^="Stop "])) :is([data-composer-surface-variant],[data-composer-surface]){outline:1px solid ${prefs.tint}88;outline-offset:1px;animation:ptRunning 2.4s ease-in-out infinite}
        @media(prefers-reduced-motion:reduce){[data-codex-composer-root] :is([data-composer-surface-variant],[data-composer-surface]){animation:none!important}}`)
      if(prefs.dates)rules.push('[data-pt-date]::before{content:attr(data-pt-date);font-size:11px;opacity:.66;white-space:nowrap;margin-inline-end:5px;pointer-events:none}')
      extraStyle.textContent=rules.join('\n')
      if(!extraStyle.isConnected)document.head.append(extraStyle)
    }
    if(prefs.quick&&!quick?.isConnected){
      const bar=document.querySelector('[data-app-shell-titlebar-content]')||document.querySelector('[data-app-shell-main-titlebar]')||document.querySelector('[data-app-shell-titlebar]')
      if(bar){
        quick=document.createElement('button')
        quick.type='button';quick.title='PowerTools';quick.ariaLabel='PowerTools 概览'
        quick.style.cssText='display:grid;place-items:center;flex:none;width:30px;height:30px;border-radius:10px;cursor:pointer;color:inherit;-webkit-app-region:no-drag'
        quick.innerHTML=ico('sliders-horizontal')
        quick.firstElementChild.style.cssText='width:17px;height:17px'
        quick.onclick=e=>{e.stopPropagation();openDashboard()}
        bar.append(quick)
      }
    }else if(!prefs.quick)quick?.remove()
    renderRounds()
    if(!prefs.dates){if(datesOn)clearDates();return}
    datesOn=true
    for(const el of document.querySelectorAll('[data-app-action-sidebar-thread-id]')){
      const id=clean(el.dataset.appActionSidebarThreadId)
      if(!/^[0-9a-f]{8}-[0-9a-f]{4}-7/i.test(id))continue
      const d=new Date(parseInt(id.replaceAll('-','').slice(0,12),16))
      if(d.getFullYear()<2020||+d>Date.now()+86400000)continue
      const label=pad(d.getMonth()+1)+'/'+pad(d.getDate())
      if(el.dataset.ptDate!==label)el.dataset.ptDate=label
    }
  }
  const choice=(obj,v)=>Object.entries(obj).map(([k,label])=>`<option value="${esc(k)}" ${k===v?'selected':''}>${esc(label)}</option>`).join('')
  function segments(items,active,action){
    return `<div class="segments">${Object.entries(items).map(([id,label])=>`<button type="button" data-${action}="${id}" aria-pressed="${active===id}">${label}</button>`).join('')}</div>`
  }
  const searchField=(label,field,value='')=>`<label class="find">${ico('magnifying-glass')}<input type="search" placeholder="${label}" aria-label="${label}" data-find="${field}" value="${esc(value)}"></label>`
  function setting(id){
    const [group,,label,hint,choices]=options[id]
    const v=prefs[id],attr=`data-pref="${id}" aria-label="${label}"`
    let control=`<input type="checkbox" role="switch" ${attr} ${v?'checked':''}>`
    if(choices==='color')control=palettes.map(color=>`<button style="--c:${color}" class="swatch" data-color="${color}" aria-label="${color}">${color===v?ico('check'):''}</button>`).join('')+`<input type="color" ${attr} value="${v}" title="自定义颜色">`
    else if(choices==='rate')control=`<small>1 USD =</small><input type="number" ${attr} min="0.0001" max="10000" step="any" placeholder="输入汇率" value="${v||''}"><small>CNY</small>`
    else if(Array.isArray(choices))control=`<input type="range" ${attr} min="${choices[0]}" max="${choices[1]}" value="${v}"><output>${v}%</output>`
    else if(choices)control=`<select ${attr}>${choice(choices,v)}</select>`
    return `<div class="option" data-option="${id}"><div><b>${label}</b><small>${hint}</small></div><div class="actions">${control}</div></div>`
  }
  function previewOptions(){
    if(!prefs.enabled)return '<small>增强已暂停</small>'
    if(group==='general')return `<span class="sample" style="background:${prefs.bubble?`color-mix(in srgb,${prefs.tint} ${prefs.blend}%,transparent)`:'var(--rail)'};border-color:${prefs.bubble?prefs.tint+'55':'transparent'}">帮我检查一下这段代码</span>`
    const symbols=prefs.iconsOnly
    const color=prefs.warn&&82>=prefs.threshold?'var(--warn)':'var(--sub)'
    return `<span class="demo-bar">${prefs.context?`<span style="color:${color}">${Ring({percent:82}).outerHTML}${symbols?'':'82.0%'}</span>`:''}
      ${prefs.speed?`<span style="color:${prefs.style==='gray'?'var(--sub)':'var(--health)'}">${ico('gauge')}${symbols?'':'146.3 tok/s'}</span>`:''}
      ${prefs.quota!=='off'?`<span style="color:${prefs.style==='gray'?'var(--sub)':'var(--blue)'}">${Ring({percent:62}).outerHTML}${symbols?'':'62%'}</span>`:''}
      ${!prefs.context&&!prefs.speed&&prefs.quota==='off'?'状态栏已隐藏':''}</span>`
  }
  function settingsPage(){
    return `<div class="line filters">${segments(settingsGroups,group,'group')}${searchField('搜索设置','settings',query)}</div><div data-settings>${settingRows()}</div>`
  }
  function settingRows(){
    const filter=query.trim().toLowerCase()
    let rows=''
    for(const [g,title] of Object.entries(settingsGroups)){
      if(!filter&&group!==g)continue
      const ids=Object.keys(options).filter(k=>options[k][0]===g&&(!filter||[title,...options[k].slice(2,4)].join(' ').toLowerCase().includes(filter)))
      if(!ids.length)continue
      const section=id=>{
        if(id==='fx'&&prefs.currency!=='CNY'&&!filter)return ''
        if(filter||g!=='stats')return setting(id)
        const label={cli:'合并统计其他来源用量',range:'概览与费用',context:'输入框与对话'}[id]
        const count=id==='cli'?`<small class="tag" data-source-count>${enabledCount()} / ${extraSources.length}</small>`:''
        return (label?`<div class="line option group-title"><b>${label}</b>${count}</div>`:'')+setting(id)
      }
      rows+=`<div class="line section-label"><b>${title}</b><button class="text-btn" data-reset="${g}">${ico('arrow-counter-clockwise')}恢复本组默认</button></div><div class="sheet">${ids.map(section).join('')}
      ${!filter&&['general','stats'].includes(g)?`<div class="option preview"><small>外观预览 · 示例</small><div data-preview>${previewOptions()}</div></div>`:''}</div>`
    }
    if(!filter&&group==='system')rows+=`<div class="sheet"><div class="option"><div><b>迁移设置</b><small>只包含界面偏好。粘贴之前复制的 JSON 即可导入。</small></div><div class="actions"><button class="pill" data-copy="config">复制配置</button><button class="pill" data-import>导入配置</button></div></div>
    <div class="import" hidden><textarea aria-label="粘贴 JSON 配置" placeholder="粘贴 JSON 配置" maxlength="12000"></textarea><button class="pill" data-apply>应用配置</button></div>
    <div class="option"><div><b>Codex PowerTools</b><small>统计在本机完成。清除单价不会影响用量记录。</small></div><span class="tag">v0.10.7</span></div></div>`
    return rows||empty('没有匹配的设置','试试搜索「额度」或「气泡」')
  }
