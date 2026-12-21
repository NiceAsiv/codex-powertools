const key='codex-powertools.display.v1'
  const periods={cycle:'本轮周限额内用量',today:'今天',day:'最近 24 小时',yesterday:'昨天',week:'本周',month:'本月',recent:'最近 30 天',all:'全部时间',current:'当前会话',custom:'自定义'}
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
    context:['stats',true,'上下文圆环','显示当前对话占用的窗口比例。'],
    speed:['stats',true,'速度与统计','按相邻请求间隔估算生成速度。'],
    style:['stats','normal','状态栏样式','窄窗口自动调整排列。',{normal:'语义彩色',gray:'静谧灰',icons:'仅图标'}],
    quota:['stats','off','输入框额度指示器','显示剩余比例。未上报或已过期的窗口自动隐藏。',{off:'关闭',auto:'自动',hour:'5 小时',week:'周限额',both:'双环'}],
    warn:['stats',true,'上下文提醒','占用达到阈值时圆环变为琥珀色。'],
    threshold:['stats',80,'提醒阈值','仅改变颜色，不触发压缩。',[50,100]],
    unit:['stats','short','计数单位','用于用量概览和事件列表。',{short:'K / M / B',zh:'万 / 亿',exact:'完整数字'}],
    range:['stats','cycle','默认时间范围','没有周额度快照时，本轮用量回退到本周。',Object.fromEntries(Object.entries(periods).filter(([k])=>k!=='custom'))],
    cli:['stats',true,'合并本机 CLI 用量','一并统计日志中标记为 CLI 的请求。'],
    duration:['stats',false,'每轮用时','在已完成的回复下方显示耗时。'],
    footer:['stats',false,'单轮底栏统计','显示本轮的请求数、输出和缓存命中率。'],
    outline:['chat',true,'对话目录','从圆环或速度卡片打开提问和已加载的回答标题。'],
    session:['chat',true,'会话快捷操作','复制当前会话 ID 或终端续聊命令。'],
    follow:['chat',false,'平滑跳转','从目录定位回答时平滑滚动。'],
    refresh:['system',false,'自动刷新用量','打开统计页时每分钟更新一次，关闭后停止。']
  }
  function parseOptions(input={}){
    return Object.fromEntries(Object.entries(options).map(([id,[,fallback,,,choices]])=>{
      const v=input?.[id]
      const valid=choices==='color'?/^#[0-9a-f]{6}$/i.test(v)&&typeof v==='string':
        Array.isArray(choices)?Number.isInteger(v)&&v>=choices[0]&&v<=choices[1]:
        choices?typeof v==='string'&&Object.hasOwn(choices,v):typeof v==='boolean'
      return [id,valid?v:fallback]
    }))
  }
  function stored(k){
    try{return JSON.parse(localStorage.getItem(k)||'{}')}catch{return {}}
  }
  let prefs=parseOptions(stored(key)),extraStyle,quick,datesOn=false
  const views=new Set()
  function savePrefs(){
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
  let hasRounds=false
  function clearRounds(){
    document.querySelectorAll('[data-pt-round]').forEach(n=>n.removeAttribute('data-pt-round'))
    hasRounds=false
  }
  function renderRounds(){
    const rows=detail.speed?.rounds
    if(!rows?.length||!prefs.duration&&!prefs.footer){if(hasRounds)clearRounds();return}
    const byId=new Map(rows.map(r=>[r.key,r]))
    for(const el of document.querySelectorAll('[data-content-search-turn-key]')){
      const k=el.dataset.contentSearchTurnKey.match(/[a-f\d]{8}-(?:[a-f\d]{4}-){3}([a-f\d]{12})/i)?.[1]
      const row=byId.get(k)
      if(!row){el.removeAttribute('data-pt-round');continue}
      const labels=[]
      if(prefs.duration)labels.push('用时 '+ms(row.duration))
      if(prefs.footer&&row.requests){
        labels.push(row.requests+' 次请求','输出 '+amount(row.output))
        if(row.input)labels.push('缓存 '+pct(100*row.cached/row.input))
      }
      if(el.dataset.ptRound!==labels.join('  ·  '))el.dataset.ptRound=labels.join('  ·  ')
      hasRounds=true
    }
  }
  function removeExtras(){extraStyle?.remove();quick?.remove();if(datesOn)clearDates();if(hasRounds)clearRounds()}
  function applyExtras(force=false){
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
    else if(Array.isArray(choices))control=`<input type="range" ${attr} min="${choices[0]}" max="${choices[1]}" value="${v}"><output>${v}%</output>`
    else if(choices)control=`<select ${attr}>${choice(choices,v)}</select>`
    return `<div class="option" data-option="${id}"><div><b>${label}</b><small>${hint}</small></div><div class="actions">${control}</div></div>`
  }
  function previewOptions(){
    if(!prefs.enabled)return '<small>增强已暂停</small>'
    if(group==='general')return `<span class="sample" style="background:${prefs.bubble?`color-mix(in srgb,${prefs.tint} ${prefs.blend}%,transparent)`:'var(--rail)'};border-color:${prefs.bubble?prefs.tint+'55':'transparent'}">帮我检查一下这段代码</span>`
    const symbols=prefs.style==='icons'
    const color=prefs.warn&&82>=prefs.threshold?'var(--warn)':'var(--sub)'
    return `<span class="demo-bar">${prefs.context?`<span style="color:${color}">${Ring({percent:82}).outerHTML}${symbols?'':'82.0%'}</span>`:''}
      ${prefs.speed?`<span style="color:${prefs.style==='gray'?'var(--sub)':'var(--health)'}">${ico('gauge')}${symbols?'':'146.3 tok/s'}</span>`:''}
      ${prefs.quota!=='off'?`<span style="color:var(--blue)">${Ring({percent:62}).outerHTML}${symbols?'':'62%'}</span>`:''}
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
      rows+=`<div class="line section-label"><b>${title}</b><button class="text-btn" data-reset="${g}">${ico('arrow-counter-clockwise')}恢复本组默认</button></div><div class="sheet">${ids.map(setting).join('')}
      ${!filter&&['general','stats'].includes(g)?`<div class="option preview"><small>外观预览 · 示例</small><div data-preview>${previewOptions()}</div></div>`:''}</div>`
    }
    if(!filter&&group==='system')rows+=`<div class="sheet"><div class="option"><div><b>迁移设置</b><small>只包含界面偏好。粘贴之前复制的 JSON 即可导入。</small></div><div class="actions"><button class="pill" data-copy="config">复制配置</button><button class="pill" data-import>导入配置</button></div></div>
    <div class="import" hidden><textarea aria-label="粘贴 JSON 配置" placeholder="粘贴 JSON 配置" maxlength="12000"></textarea><button class="pill" data-apply>应用配置</button></div>
    <div class="option"><div><b>Codex PowerTools</b><small>统计在本机完成。清除单价不会影响用量记录。</small></div><span class="tag">v0.10.2</span></div></div>`
    return rows||empty('没有匹配的设置','试试搜索「额度」或「气泡」')
  }
