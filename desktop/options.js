  const versionLabel=/*VERSION*/""
  const periods={cycle:tx('本轮周限额内用量'),today:tx('今天'),day:tx('最近 24 小时'),yesterday:tx('昨天'),week:tx('本周'),month:tx('本月'),recent:tx('最近 30 天'),all:tx('全部时间'),custom:tx('自定义')}
  const sourceNames={desktop:tx('主会话'),cli:'Codex CLI',agent:tx('子智能体'),review:tx('后台审核')}
  const extraSources=['cli','agent','review']
  const enabledCount=()=>extraSources.filter(k=>prefs[k]).length
  const palettes=['#3176dc','#657791','#36836a','#aa7031','#825eb6','#c05a7e']
  const settingsGroups={general:tx('常规与外观'),motion:tx('动效与侧栏'),stats:tx('统计与增强'),chat:tx('对话工具'),system:tx('系统与维护')}
  // Whitelist settings for initial load, import and per-group reset.
  const options={
    enabled:['general',true,tx('启用 PowerTools'),tx('暂停增强时保留侧栏入口和已有配置。')],
    language:['general','auto',tx('语言'),tx('仅更改 PowerTools 和托盘的显示语言。'),{auto:tx('跟随 Codex'),zh:'简体中文',en:'English'}],
    theme:['general','auto',tx('面板主题'),tx('跟随 Codex，或单独选择深浅外观。'),{auto:tx('跟随客户端'),light:tx('浅色'),dark:tx('深色')}],
    compact:['general',false,tx('紧凑排版'),tx('收紧对话正文的段落间距，保留代码块字号。')],
    font:['general','bundled',tx('面板字体'),tx('仅作用于 PowerTools。'),{bundled:'Inter + Noto Sans SC',system:tx('系统字体')}],
    bubble:['general',false,tx('用户消息气泡着色'),tx('为你发出的消息添加底色和细边框。')],
    tint:['general',palettes[0],tx('气泡颜色'),tx('选择预设或自定义颜色。'),'color'],
    blend:['general',18,tx('混合强度'),tx('调整消息底色浓度。'),[5,50]],
    quick:['motion',false,tx('标题栏快捷入口'),tx('侧栏收起时也能直接打开概览。')],
    glow:['motion',false,tx('工作时输入框流光'),tx('仅在生成时显示，跟随系统减少动态效果偏好。')],
    halo:['motion','off',tx('输入框额度光环'),tx('沿边框显示剩余额度。自动模式取剩余比例最低的有效窗口。'),{off:tx('关闭'),auto:tx('自动'),hour:tx('5 小时'),week:tx('周限额')}],
    dates:['motion',false,tx('侧栏会话日期'),tx('在支持的本地会话旁标记创建日期。')],
    hover:['motion',true,tx('悬停查看明细'),tx('关闭后仍可单击固定明细卡片。')],
    cli:['stats',true,tx('合并 Codex CLI 用量'),tx('计入本机标记为 CLI 的独立会话。')],
    agent:['stats',true,tx('合并子智能体用量'),tx('计入单独记录的子任务，主会话数保持不变。')],
    review:['stats',true,tx('合并后台审核用量'),tx('计入明确标记的权限审核和 codex-auto-review 请求。')],
    range:['stats','cycle',tx('默认时间范围'),tx('下次打开面板时应用。没有有效的周额度快照时显示本周。'),Object.fromEntries(Object.entries(periods).filter(([k])=>k!=='custom'))],
    overviewQuota:['stats',false,tx('概览显示账号额度'),tx('在概览上方显示最近上报的剩余额度和重置时间。')],
    mask:['stats',false,tx('隐藏项目名称'),tx('用编号代替统计面板、搜索和错误摘要里的项目名与会话标识。')],
    unit:['stats','short',tx('Token 计数单位'),tx('用于用量概览和事件列表。'),{short:'K / M / B',zh:tx('万 / 亿'),exact:tx('完整数字')}],
    basis:['stats','custom',tx('费用估算口径'),tx('切换后重新估算历史费用，保留已保存的自定义单价。'),{custom:tx('自定义优先'),official:tx('仅 OpenAI 官方价')}],
    writeTTL:['stats','30m',tx('缓存写入时长'),tx('仅用于有写入量但未记录时长的请求。已知的 30 分钟和 12 小时写入量始终分别计价。'),{'30m':tx('30 分钟'),'12h':tx('12 小时'),skip:tx('跳过该请求')}],
    currency:['stats','USD',tx('费用显示币种'),tx('仅换算面板显示金额，自定义单价始终以美元填写。'),{USD:'USD ($)',CNY:'CNY (¥)'}],
    fx:['stats',0,tx('美元兑人民币汇率'),tx('输入 1 美元折合的人民币金额。留空时仍显示美元。'),'rate'],
    context:['stats',true,tx('上下文圆环'),tx('显示当前对话占用的窗口比例。')],
    speed:['stats',true,tx('速度与统计'),tx('按相邻请求间隔估算生成速度。')],
    style:['stats','normal',tx('底栏指标样式'),tx('设置圆环、速度和额度指示器的配色。'),{normal:tx('语义彩色'),gray:tx('静谧灰')}],
    iconsOnly:['stats',false,tx('仅显示图标'),tx('隐藏输入框底栏的数字，悬停或点击图标查看明细。')],
    quota:['stats','off',tx('输入框额度指示器'),tx('显示剩余比例。未上报或已过期的窗口自动隐藏。'),{off:tx('关闭'),auto:tx('自动'),hour:tx('5 小时'),week:tx('周限额'),both:tx('双环')}],
    warn:['stats',true,tx('上下文提醒'),tx('圆环和百分比随占用率由绿渐变为琥珀色，接近满窗时变红。')],
    threshold:['stats',80,tx('提醒阈值'),tx('仅改变颜色，不触发压缩。'),[50,100]],
    popoverCharts:['stats',true,tx('浮窗图表'),tx('显示上下文占用条、缓存条和速度曲线。关闭后保留数值明细。')],
    dubiasShortcut:['stats',false,tx('Dubias 快捷入口'),tx('在上下文浮窗中显示模型指纹检测入口。')],
    popoverTools:['stats',false,tx('浮窗底部工具栏'),tx('在上下文和速度浮窗中显示目录、会话 ID、续聊和概览。可在「对话工具」中调整。')],
    duration:['stats',false,tx('每轮用时'),tx('在已完成的回复下方显示耗时。')],
    footer:['stats',false,tx('每轮底栏统计'),tx('显示模型、请求数、Token 和缓存命中率。整轮可定价时显示估算费用。')],
    outline:['chat',true,tx('对话目录'),tx('从圆环或速度卡片打开提问和已加载的回答标题。')],
    session:['chat',true,tx('会话快捷操作'),tx('复制当前会话 ID 或终端续聊命令。')],
    follow:['chat',false,tx('平滑跳转'),tx('从目录定位回答时平滑滚动。')],
    autoCheck:['system',true,tx('启动时自动检查更新'),tx('启动后及每 12 小时检查一次 NiceAsiv/codex-powertools 的 GitHub Release。')],
    autoInstall:['system',false,tx('空闲时自动热更新'),tx('自动下载并校验兼容的稳定版。关掉面板后，本机会话空闲 30 秒即可生效。有草稿时会继续等待。')],
    refresh:['system',false,tx('自动刷新用量'),tx('打开统计页时每分钟更新一次，关闭后停止。')]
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
  let appliedBasis=prefs.basis,appliedTTL=prefs.writeTTL
  const views=new Set()
  function savePrefs(){
    queueMicrotask(changeLanguage)
    if(appliedBasis!==prefs.basis||appliedTTL!==prefs.writeTTL){
      appliedBasis=prefs.basis
      appliedTTL=prefs.writeTTL
      roundCache=null
      for(const row of report?.rows||[])row.cost=charge(row)
    }
    try{localStorage.setItem(key,JSON.stringify(prefs))}catch{notice(tx('此窗口未允许本地保存'))}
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
    if(prefs.duration)labels.push(`${tx('用时')} `+ms(row.duration))
    if(prefs.footer&&row.requests){
      const parts=row.parts||[]
      const names=[...new Set(parts.map(p=>p.model).filter(Boolean))]
      if(names.length)labels.push(names.length>1?names[0]+` ${tx('等')} `+names.length+` ${tx('个模型')}`:names[0])
      labels.push(row.requests+` ${tx('次请求')}`,amount(row.input+row.output)+' Token',`${tx('输出')} `+amount(row.output))
      if(row.input&&!row.incomplete)labels.push(`${tx('缓存')} `+pct(100*row.cached/row.input))
      if(parts.length&&!row.incomplete){
        const costs=parts.map(p=>charge(p,p.long))
        if(costs.every(num))labels.push(`${tx('约')} `+money(costs.reduce((a,b)=>a+b,0)))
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
        quick.type='button';quick.title='PowerTools';quick.ariaLabel=tx('PowerTools 概览')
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
    if(choices==='color')control=palettes.map(color=>`<button style="--c:${color}" class="swatch" data-color="${color}" aria-label="${color}">${color===v?ico('check'):''}</button>`).join('')+`<input type="color" ${attr} value="${v}" title="${tx('自定义颜色')}">`
    else if(choices==='rate')control=`<small>1 USD =</small><input type="number" ${attr} min="0.0001" max="10000" step="any" placeholder="${tx('输入汇率')}" value="${v||''}"><small>CNY</small>`
    else if(Array.isArray(choices))control=`<input type="range" ${attr} min="${choices[0]}" max="${choices[1]}" value="${v}"><output>${v}%</output>`
    else if(choices)control=`<select ${attr}>${choice(choices,v)}</select>`
    return `<div class="option" data-option="${id}"><div><b>${label}</b><small>${hint}</small></div><div class="actions">${control}</div></div>`
  }
  function previewOptions(){
    if(!prefs.enabled)return `<small>${tx('增强已暂停')}</small>`
    if(group==='general')return `<span class="sample" style="background:${prefs.bubble?`color-mix(in srgb,${prefs.tint} ${prefs.blend}%,transparent)`:'var(--rail)'};border-color:${prefs.bubble?prefs.tint+'55':'transparent'}">${tx('帮我检查一下这段代码')}</span>`
    const symbols=prefs.iconsOnly
    const color=contextColor(82)||'var(--sub)'
    return `<span class="demo-bar">${prefs.context?`<span style="color:${color}">${Ring({percent:82}).outerHTML}${symbols?'':'82.0%'}</span>`:''}
      ${prefs.speed?`<span style="color:${prefs.style==='gray'?'var(--sub)':'var(--health)'}">${ico('gauge')}${symbols?'':'146.3 tok/s'}</span>`:''}
      ${prefs.quota!=='off'?`<span style="color:${prefs.style==='gray'?'var(--sub)':'var(--blue)'}">${Ring({percent:62}).outerHTML}${symbols?'':'62%'}</span>`:''}
      ${!prefs.context&&!prefs.speed&&prefs.quota==='off'?tx('状态栏已隐藏'):''}</span>`
  }
  function settingsPage(){
    return `<div class="line filters">${segments(settingsGroups,group,'group')}${searchField(tx('搜索设置'),'settings',query)}</div><div data-settings>${settingRows()}</div>`
  }
  function settingRows(){
    const filter=query.trim().toLowerCase()
    let rows=''
    for(const [g,title] of Object.entries(settingsGroups)){
      if(!filter&&group!==g)continue
      const ids=Object.keys(options).filter(k=>options[k][0]===g&&(!filter||[title,...options[k].slice(2,4)].join(' ').toLowerCase().includes(filter)))
      const about=g==='system'&&(!filter||tx('关于 codex powertools 版本 发布说明 检查更新 自动热更新 github release').includes(filter)||ids.some(k=>['autoCheck','autoInstall'].includes(k)))
      if(g==='stats'&&(!filter||('dubias model fingerprint 模型检测 模型指纹 一键检测 '+title.toLowerCase()).includes(filter))){
        rows+=`<div class="line section-label"><b>Dubias · ${tx('模型指纹检测')}</b></div><div class="sheet" data-detection>${detectionPanel()}</div>`
      }
      if(!ids.length&&!about)continue
      const section=id=>{
        if(id==='fx'&&prefs.currency!=='CNY'&&!filter)return ''
        if(filter||g!=='stats')return setting(id)
        const label={cli:tx('合并统计其他来源用量'),range:tx('概览与费用'),context:tx('输入框与对话'),popoverCharts:tx('指标浮窗'),duration:tx('回复统计')}[id]
        const count=id==='cli'?`<small class="tag" data-source-count>${enabledCount()} / ${extraSources.length}</small>`:''
        return (label?`<div class="line option group-title"><b>${label}</b>${count}</div>`:'')+setting(id)
      }
      rows+=`<div class="line section-label"><b>${title}</b><button class="text-btn" data-reset="${g}">${ico('arrow-counter-clockwise')}${tx('恢复本组默认')}</button></div><div class="sheet">${about?`<div class="option" data-release>${releaseRow()}</div>`:''}${ids.map(section).join('')}
      ${!filter&&['general','stats'].includes(g)?`<div class="option preview"><small>${tx('外观预览 · 示例')}</small><div data-preview>${previewOptions()}</div></div>`:''}</div>`
    }
    if(!filter&&group==='system')rows+=`<div class="sheet"><div class="option"><div><b>${tx('迁移设置')}</b><small>${tx('只包含界面偏好。粘贴之前复制的 JSON 即可导入。')}</small></div><div class="actions"><button class="pill" data-copy="config">${tx('复制配置')}</button><button class="pill" data-import>${tx('导入配置')}</button></div></div>
    <div class="import" hidden><textarea aria-label="${tx('粘贴 JSON 配置')}" placeholder="${tx('粘贴 JSON 配置')}" maxlength="12000"></textarea><button class="pill" data-apply>${tx('应用配置')}</button></div>
    </div>`
    return rows||empty(tx('没有匹配的设置'),tx('试试搜索「额度」或「气泡」'))
  }
