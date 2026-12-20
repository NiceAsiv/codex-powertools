function Extra({data,action}){
 const [settings,setSettings]=R.useState(prefs)
 const settingsCategories=[
        ['general',text('常规与外观','General')],
        ['beams',text('动效与侧栏','Motion & Sidebar')],
        ['features',text('统计与增强','Stats & Chat')],
        ['accounts',text('账号与网络','Accounts & Proxy')],
        ['system',text('系统与维护','System')],
        ['beta',text('高级功能','Advanced')]
      ];
 const [activeCat,setCat]=R.useState(()=>globalThis.__ptCategory||'general'),[searchQuery,changeSearch]=R.useState('')
 const settingsId=R.useId(),categoryIndicator=useTabIndicator(activeCat),searchRef=R.useRef(null),settingsPane=R.useRef(null),clearSearch=()=>changeSearch(''),trimmedQuery=searchQuery.trim().toLowerCase()
 function activateCategory(id){clearSearch();globalThis.__ptCategory=id;setCat(id);settingsPane.current?.scrollTo(0,0)}
 function apply(next){
 setSettings(next)
 if(location.protocol!=='about:'){
 localStorage.ptPreferences=JSON.stringify(next)
 for(const k of ['days','interval'])if(settings[k]!==next[k])action(k,next[k])
 document.dispatchEvent(new Event('pt-preferences'))
 }
 }
 const rows=[
 ['general','常规与外观','enabled','启用 PowerTools','控制底栏指标和账户增强，保留管理入口与设置。'],
 ['general','常规与外观','systemFont','本地字体','使用系统界面字体，关闭时使用 Google Sans Flex。'],
 ['beams','动效与侧栏','motion','界面动效','在管理面板中启用标签切换和悬停动效。'],
 ['beams','动效与侧栏','sidebar','侧栏账号切换器','在左侧栏底部显示套餐和配套头像。'],
 ['features','统计与进度','context','上下文圆环','在输入框底栏显示上下文占用和拆解浮窗。'],
 ['features','统计与进度','speed','速度与统计','显示生成速度仪表，点击查看会话统计详情。'],
 ['features','统计与进度','mono','底栏指标样式','切换速度仪表和上下文圆环的配色。',[[false,'语义彩色'],[true,'单色']]],
 ['features','统计与进度','icons','仅显示图标','隐藏底栏指标的内联数字，保留完整浮窗。'],
 ['features','统计与进度','subagentTelemetry','子智能体上下文与统计','在上下文和速度浮窗展示独立的子会话用量、模型及参考费用。'],
 ['features','统计与进度','days','事件读取范围','选择请求与错误事件的默认读取范围。',[[1,'今天'],[2,'近 2 天'],[7,'近 7 天'],[30,'近 30 天']]],
 ['accounts','账号与切换','accountCard','账户额度卡','在原生账户菜单顶部显示剩余额度与重置时间。'],
 ['accounts','账号与切换','privateName','隐私打码模式','隐藏 PowerTools 中的账户名称，原生账户子菜单保持不变。'],
 ['system','数据更新','interval','自动刷新','设置管理面板自动读取本机会话日志的间隔。',[[15,'15 秒'],[60,'60 秒'],[0,'关闭']]],
 ['beta','调试信息','diagnostics','本地日志诊断','显示当前读取的事件数和跳过的文件数。'],
 ['about','关于','channel','更新渠道','稳定版仅推送正式发布版本；测试版可提前体验预发布版本，切回稳定版不会强制降级。',[['stable','稳定版 (Stable)'],['beta','测试版 (Beta)']]],
 ['about','关于','auto','启动时自动检查更新','每 12 小时检查一次 GitHub 新版本。'],
 ['about','关于','autoInstallUpdates','空闲时自动热更新','默认关闭。开启后在所有会话空闲时自动校验并热安装同大版本更新，无需重启客户端。']
 ]
 const change=(k,v)=>{
 if(k==='channel'){
 globalThis.__ptNews=null;globalThis.__ptProgress({status:'idle'})
 if(location.protocol!=='about:'){localStorage.removeItem('ptNews');localStorage.removeItem('ptLastCheck')}
 document.dispatchEvent(new Event('pt-news'))
 }
 apply({...settings,[k]:v})
 }
 function row([,,k,title,desc,items]){
 return <div className="pt-row" key={k}><div><div>{title}</div><p className="pt-muted">{desc}</p></div>
 {items?<Select label={title} value={settings[k]} items={items} onChange={v=>change(k,v)}/>:<button type="button" role="switch" aria-label={title} aria-checked={settings[k]} className="pt-codex-switch" onClick={()=>change(k,!settings[k])}/>}</div>
 }
 const matches=s=>s.toLowerCase().includes(trimmedQuery)
 const renderedSections=[]
 for(const [cat,label] of settingsCategories){
 const group=rows.filter(([c,section,,name,desc])=>cat===c&&(trimmedQuery?matches(label+section+name+desc):cat===activeCat))
 if(group.length)renderedSections.push(<section className="pt-pref-group" key={cat}>{cat!=='general'&&<h3>{group[0][1]}</h3>}<div className="pt-codex-setting">{group.map(row)}
 {cat==='beta'&&settings.diagnostics&&<div className="pt-row">请求 {data.rows.length} · 错误 {data.errors.length} · 跳过文件 {data.miss??0}</div>}
 </div></section>)
 }
 if(trimmedQuery?matches('配置与重置 恢复默认设置'):activeCat==='system')renderedSections.push(<section className="pt-pref-group" key="reset"><h3>配置与重置</h3><div className="pt-codex-setting"><div className="pt-row">恢复 PowerTools 默认显示与刷新设置<button className="pt-button-secondary" onClick={()=>apply(defaults)}>恢复默认设置</button></div></div></section>)
 const aboutMatchesSearch=false
 if(matches('关于 检查更新 版本 更新日志 GitHub 更新渠道 测试版 启动时自动检查更新 空闲时自动热更新'))renderedSections.push(<About key="about" action={action} channel={settings.channel} auto={rows.slice(-3,settings.auto?undefined:-1).map(row)}/>)
 // NAV
 // SHELL
}

function About({action,auto,channel}){
 const [progress,setProgress]=R.useState(()=>globalThis.__ptJob)
 R.useEffect(()=>{const receive=()=>setProgress(globalThis.__ptJob);document.addEventListener('pt-progress',receive);return ()=>document.removeEventListener('pt-progress',receive)},[])
 const phase=progress?.status
 const working=['preparing','downloading','verifying','installing'].includes(phase)
 const caption={waiting:'等待所有会话空闲',preparing:'准备更新…',downloading:'正在下载…',verifying:'正在校验…',installing:'正在热安装…',completed:'已完成热更新',failed:'更新失败', 'rolled-back':'已回退'}[phase]
 const install=()=>{globalThis.__ptCommand={id:crypto.randomUUID(),tag:info.tag};globalThis.__ptProgress({status:'preparing'})}
 
 const [info,setInfo]=R.useState(()=>globalThis.__ptNews||null)
 R.useEffect(()=>{const receive=()=>setInfo(globalThis.__ptNews);document.addEventListener('pt-news',receive);return ()=>document.removeEventListener('pt-news',receive)},[])
 const url='https://github.com/citizenll/codex-powertools'
 const link=(label,href)=><a className="pt-about-btn" href={href} target="_blank" rel="noopener noreferrer">{label}{icon('open_in_new',14)}</a>
 return <section className="pt-pref-group"><h3>关于</h3><div className="pt-codex-setting">
 <div className="pt-row" style={{flexWrap:'wrap',gap:8}}>
 <span className="pt-about-head">{link('Codex PowerTools',url)}<span className="pt-about-ver">v<span data-testid="agy-about-version">{version}</span></span></span>
 <div className="pt-about-actions"><button type="button" className="pt-button-secondary pt-about-btn" disabled={working||info?.busy} onClick={async()=>{setInfo({busy:true});const result=await action('check',channel);if(channel!==prefs().channel)return;setInfo(result);if(result?.tag)globalThis.__ptUpdateResult(result)}}>{icon('refresh',14)}{info?.busy?'正在检查…':'检查更新'}</button>{info?.newer&&info.installable&&<button type="button" className="pt-install" disabled={working} onClick={install}>{working?caption:phase==='failed'?'重试更新':'立即更新'}</button>}</div>
 </div>
 {caption&&<div className="pt-row pt-muted" role="status">{progress.message||caption}</div>}
 {auto}</div>
 {info&&!info.busy&&<div className="pt-version-status" role="status">{info.error||(info.newer?'发现新版本 '+info.tag:info.tag==='v'+version?'已是最新版本 · v'+version:'本地 v'+version+' 高于 GitHub 返回的版本 '+info.tag+'，请稍后重新检查。')}
 {info.newer&&<>{link("发布页",url+"/releases/latest")}<p style={{whiteSpace:'pre-wrap'}}>{info.notes}</p>{!info.installable&&<p>发布包尚未就绪，请稍后重新检查。</p>}</>}</div>}
 <details className="pt-changes"><summary>更新日志</summary><div className="pt-change-list">
 {changes.trim().split(/^## /m).slice(1).map(entry=>{const [title,...lines]=entry.trim().split('\n');return <article className="pt-change-item" key={title}><strong>{title}</strong><ul>{lines.filter(x=>x.startsWith('- ')).map(x=><li key={x}>{x.slice(2)}</li>)}</ul></article>})}
 </div></details></section>
}
