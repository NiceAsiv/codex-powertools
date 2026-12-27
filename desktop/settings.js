  // Group navigation, search and reset share the same section map. Preference
  // keys and the exported format stay stable across changes to the layout.
  const settingsGroups={
    general:[tx('常规与外观'),'gear-six',{general:tx('界面'),sidebar:tx('侧栏与快捷入口')}],
    bar:[tx('底栏与浮窗'),'gauge',{indicators:tx('底栏指标'),warn:tx('颜色与阈值'),popover:tx('指标浮窗'),tools:tx('快捷操作')}],
    chat:[tx('对话工具'),'list-bullets',{chat:tx('消息外观'),effects:tx('输入框动效'),round:tx('回复统计')}],
    stats:[tx('用量与费用'),'chart-bar',{overview:tx('概览'),sources:tx('合并统计其他来源用量'),cost:tx('费用估算')}],
    model:[tx('模型检测'),'pulse',{detection:'Dubias · '+tx('模型指纹检测')}],
    system:[tx('系统与维护'),'arrows-clockwise',{startup:tx('启动与连接'),system:tx('版本与更新'),migration:tx('迁移设置')}]
  }
  const settingsKeys=Object.keys(options)
  const modified=id=>prefs[id]!==options[id][1]
  const groupKeys=g=>settingsKeys.filter(id=>Object.hasOwn(settingsGroups[g][2],options[id][0]))
  const prerequisites={blend:['bubble'],warn:['context'],threshold:['context','warn'],
    outline:['popoverTools'],session:['popoverTools'],follow:['popoverTools','outline'],fx:['currency']}
  const inactive=id=>prerequisites[id]?.find(k=>k==='currency'?prefs.currency!=='CNY':!prefs[k])
  const keywords={
    speed:'tok/s tps tokens/s throughput 每秒 正文生成速度 吞吐量',context:'context token 百分比 上下文占用',quota:'quota 限额 5h 7d',
    iconsOnly:'数字 图标 icons',threshold:'预警 颜色 警告',theme:'dark light 深色 浅色 主题',language:'language 中文 英文 English',
    fx:'cny rmb 兑换 汇率',session:'resume 继续 终端',popoverTools:'工具栏 toolbar',dubiasShortcut:'dubias',
    tint:'气泡颜色 流光颜色 bubble color',popoverCharts:'曲线 图像 charts graph',unit:'token 单位 k m b 万 亿',
    migration:'导入配置 复制配置 导出配置 备份 迁移 粘贴 json backup import export copy settings',
    detection:'dubias 模型指纹 检测 一键检测 model fingerprint test',
    startup:'windows 登录 自启动 开机 启动 自动连接 同时打开 Codex 仅启动助手 增强窗口 加载 托盘 高级选项 强制退出 强退 自动重连 登录冲突 startup sign-in launch helper connect reconnect tray advanced force quit conflict',
    release:'关于 版本 检查更新 发布说明 about check for updates github release codex powertools'
  }
  const normalized=text=>text.normalize('NFKC').toLowerCase().trim()
  const searchIndex={}
  for(const [g,[title,,sections]] of Object.entries(settingsGroups)){
    for(const id of groupKeys(g)){
      const [section,,label,hint,choices]=options[id]
      const list=choices&&typeof choices==='object'&&!Array.isArray(choices)?Object.values(choices):[]
      searchIndex[id]=normalized([title,sections[section],label,hint,...list,keywords[id]].join(' '))
    }
  }
  let changedOnly=false,confirmReset=false,importDraft='',importOpen=false,saveState=''
  function settingsState(){
    return {changedOnly,importDraft,importOpen,saveState}
  }
  function restoreSettings(state={}){
    changedOnly=!!state.changedOnly;importOpen=!!state.importOpen
    importDraft=state.importDraft||'';saveState=state.saveState||'';confirmReset=false
  }
  function setting(id){
    const [,,label,hint,choices]=options[id]
    const parent=inactive(id),v=prefs[id]
    const attr=`id="pt-${id}" data-pref="${id}" aria-label="${label}" aria-describedby="pt-${id}-hint" ${parent?'disabled':''}`
    let control=`<input type="checkbox" role="switch" ${attr} ${v?'checked':''}>`
    if(choices==='color')control=palettes.map(color=>`<button style="--c:${color}" class="swatch" data-color="${color}" aria-pressed="${color===v}" aria-label="${color}">${color===v?ico('check'):''}</button>`).join('')+`<input type="color" ${attr} value="${v}" title="${tx('自定义颜色')}">`
    else if(choices==='rate')control=`<small>1 USD =</small><input type="number" ${attr} min="0.0001" max="10000" step="any" placeholder="${tx('输入汇率')}" value="${v||''}"><small>CNY</small>`
    else if(Array.isArray(choices))control=`<input type="range" ${attr} min="${choices[0]}" max="${choices[1]}" value="${v}" aria-valuetext="${v}%"><output>${v}%</output>`
    else if(choices)control=`<select ${attr}>${choice(choices,v)}</select>`
    const explain=parent==='currency'?tx('选择人民币后可设置汇率。'):parent?tx('需先开启')+' · '+options[parent][2]:hint
    const name=choices?`<b>${label}</b>`:`<label for="pt-${id}">${label}</label>`
    const reset=changedOnly?`<button class="single-reset" data-default="${id}" title="${tx('恢复默认值')}" aria-label="${tx('恢复默认值')} · ${label}">${ico('arrow-counter-clockwise')}</button>`:''
    return `<div class="option" data-option="${id}"><div>${name}<small id="pt-${id}-hint">${explain}</small></div><div class="actions">${control}${reset}</div></div>`
  }
  function previewOptions(){
    if(!prefs.enabled)return `<small>${tx('增强已暂停')}</small>`
    if(group==='chat')return `<span class="sample" style="background:${prefs.bubble?`color-mix(in srgb,${prefs.tint} ${prefs.blend}%,transparent)`:'var(--rail)'};border-color:${prefs.bubble?prefs.tint+'55':'transparent'}">${tx('帮我检查一下这段代码')}</span>`
    const symbols=prefs.iconsOnly
    const quota=prefs.quota==='off'?'':`<span class="allowance" data-tone="${prefs.style}" aria-label="${tx('剩余额度')}">
      ${Ring({percent:62}).outerHTML}${prefs.quota==='both'?Ring({percent:84}).outerHTML:''}</span>`
    const color=contextColor(82)||'var(--sub)'
    return `<span class="demo-bar">${prefs.context?`<span style="color:${color}">${Ring({percent:82}).outerHTML}${symbols?'':'82.0%'}</span>`:''}
      ${prefs.speed?`<span style="color:${prefs.style==='gray'?'var(--sub)':'var(--health)'}">${ico('gauge')}${symbols?'':'146.3 tok/s'}</span>`:''}
      ${quota}
      ${!prefs.context&&!prefs.speed&&prefs.quota==='off'?tx('状态栏已隐藏'):''}</span>`
  }
  function settingsPage(){
    const links=Object.entries(settingsGroups).map(([id,[name,icon]])=>
      `<button data-group="${id}">${ico(icon)}${name}</button>`).join('')
    return `<div class="settings-layout">
      <aside class="settings-rail" aria-label="${tx('设置')}">
        <div class="settings-search">${searchField(tx('搜索设置'),'settings',query)}<kbd aria-hidden="true">Ctrl F</kbd>
          ${button(tx('清空搜索'),'x','clear-settings')}</div>
        <div class="settings-links">${links}</div>
        <button data-modified>${ico('sliders-horizontal')}${tx('已修改')}<span></span></button>
      </aside>
      <div data-settings>${settingRows()}</div>
    </div>`
  }
  function importPanel(){
    return `<div class="option"><div><b>${tx('迁移设置')}</b><small>${tx('只包含界面偏好。粘贴之前复制的 JSON 即可导入。')}</small></div><div class="actions"><button class="pill" data-copy="config">${tx('复制配置')}</button><button class="pill" data-import aria-expanded="${importOpen}">${tx('导入配置')}</button></div></div>
    <div class="import" ${importOpen?'':'hidden'}><textarea aria-label="${tx('粘贴 JSON 配置')}" placeholder="${tx('粘贴 JSON 配置')}" maxlength="12000">${esc(importDraft)}</textarea><button class="pill" data-apply>${tx('应用配置')}</button></div>`
  }
  function settingRows(){
    const filter=normalized(query),words=filter.split(/\s+/)
    const match=text=>words.every(w=>text.includes(w))
    const browsing=!filter&&!changedOnly
    const ids=settingsKeys.filter(id=>(!changedOnly||modified(id))&&match(searchIndex[id]))
    const visible=new Set(ids)
    if(filter&&!changedOnly)for(const id of ids)for(const parent of prerequisites[id]||[])visible.add(parent)
    let rows='',hits=ids.length
    for(const [g,[title,,sections]] of Object.entries(settingsGroups)){
      if(browsing&&group!==g)continue
      for(const [section,label] of Object.entries(sections)){
        const fields=settingsKeys.filter(id=>options[id][0]===section&&visible.has(id)&&(!browsing||!inactive(id)))
        let extra='',attrs=''
        if(!changedOnly){
          const show=id=>match(normalized([title,label,keywords[id]].join(' ')))
          if(section==='detection'&&show('detection')){extra=detectionPanel();attrs=' data-detection';hits++}
          if(section==='migration'&&show('migration')){extra=importPanel();hits++}
          if(section==='startup'&&show('startup')){extra=startupPanel();attrs=' data-startup-panel';hits++}
          if(section==='system'&&(show('release')||fields.some(id=>id==='autoCheck'||id==='autoInstall'))){
            extra=`<div class="option" data-release>${releaseRow()}</div>`;hits++
          }
        }
        if(!fields.length&&!extra)continue
        const count=section==='sources'?`<small data-source-count>${enabledCount()} / ${extraSources.length}</small>`:''
        const preview=browsing&&(section==='warn'||section==='indicators'&&!prefs.context||section==='chat'&&prefs.bubble)?
          `<div class="option preview"><small>${tx('外观预览 · 示例')}</small><div data-preview>${previewOptions()}</div></div>`:''
        const name=browsing?label:title+' · '+label
        rows+=`<section class="pref-section"><div class="line section-label"><b>${name}</b>${count}</div>
          <div class="sheet"${attrs}>${extra}${fields.map(setting).join('')}${preview}</div></section>`
      }
    }
    const heading=filter?tx('搜索结果'):changedOnly?tx('已修改'):settingsGroups[group][0]
    const actions=browsing&&group!=='model'?`<button class="text-btn" data-reset="${group}">${ico('arrow-counter-clockwise')}${tx('恢复本组默认')}</button>`:''
    const paused=!prefs.enabled&&(browsing?group!=='general':!visible.has('enabled'))
    return `<div class="line settings-title"><h2>${heading}${!browsing?' · '+hits:''}</h2>
      <div class="actions"><small data-save aria-live="polite"></small>${actions}</div></div>
      ${confirmReset&&actions?`<div class="line reset-check">${tx('本组的修改将恢复为默认值。')}<div class="actions"><button class="pill" data-cancel-reset>${tx('取消')}</button><button class="primary" data-confirm-reset>${tx('确认恢复')}</button></div></div>`:''}
      ${paused?`<div class="line reset-check">${tx('增强已暂停')}<button class="text-btn" data-enable>${tx('启用 PowerTools')}</button></div>`:''}
      ${rows||(filter?empty(tx('没有匹配的设置'),tx('试试搜索「额度」或「气泡」')):empty(tx('所有设置均为默认值')))}`
  }
  function syncSettings(){
    const rail=modal?.querySelector('.settings-rail')
    if(!rail)return
    for(const b of rail.querySelectorAll('[data-group]')){
      b.setAttribute('aria-pressed',String(!query.trim()&&!changedOnly&&group===b.dataset.group))
    }
    rail.querySelector('[data-clear-settings]').hidden=!query
    rail.querySelector('[data-find=settings]').setAttribute('aria-keyshortcuts','Control+f')
    rail.querySelector('[data-modified]').setAttribute('aria-pressed',String(changedOnly))
    rail.querySelector('[data-modified] span').textContent=settingsKeys.filter(modified).length
    const reset=modal.querySelector('[data-reset]')
    if(reset)reset.disabled=!groupKeys(group).some(modified)||confirmReset
    const state=modal.querySelector('[data-save]')
    state.classList.toggle('bad',saveState==='failed')
    state.textContent=saveState==='failed'?tx('此窗口未允许本地保存'):saveState==='saved'?tx('已保存'):''
  }
  function refreshSettings({top=false,focus}={}){
    const rows=modal.querySelector('[data-settings]')
    closePicker()
    rows.innerHTML=settingRows()
    enhanceMenus(rows)
    syncSettings()
    if(top)modal.querySelector('article').scrollTop=0
    if(focus)(modal.querySelector(focus)||modal.querySelector('[data-find=settings]'))?.focus({preventScroll:true})
  }
