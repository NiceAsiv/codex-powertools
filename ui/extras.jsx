function Extra({data,action}){
 const [settings,setSettings]=R.useState({days:location.protocol==='about:'?data.days:Number(localStorage.ptDays)||1,interval:location.protocol==='about:'?'15':localStorage.ptInterval||'15'})
 const rows=[['usage','days','事件读取范围','选择请求与错误事件的默认读取范围。',[[1,'今天'],[2,'近 2 天'],[7,'近 7 天'],[30,'近 30 天']]],['refresh','interval','自动刷新','设置管理面板自动读取本机会话日志的间隔。',[[15,'15 秒'],[60,'60 秒'],[0,'关闭']]]]
 const settingsCategories=[['usage','统计与增强'],['refresh','刷新设置'],['about','关于']]
 const [activeCat,activateCategory]=R.useState('usage'),[searchQuery,changeSearch]=R.useState('')
 const settingsId=R.useId(),categoryIndicator=useTabIndicator(activeCat),searchRef=R.useRef(null),settingsPane=R.useRef(null),clearSearch=()=>changeSearch(''),trimmedQuery=searchQuery.trim()
 const renderedSections=rows.filter(([cat,k,label,desc])=>trimmedQuery?(label+desc).includes(trimmedQuery):activeCat===cat).map(([cat,k,label,desc,items])=><section key={k}><h3>{cat==='usage'?'用量统计':'数据更新'}</h3><div className="pt-codex-setting"><div className="pt-row"><div><div>{label}</div><p className="pt-muted">{desc}</p></div><Select items={items} value={settings[k]} label={label} onChange={v=>{setSettings({...settings,[k]:v});action(k,v)}}/></div></div></section>)
 const aboutMatchesSearch=false
 if(trimmedQuery?('关于 检查更新 版本 更新日志 GitHub'.includes(trimmedQuery)):activeCat==='about')renderedSections.push(<About key="about" action={action}/>)
 // NAV
 // SHELL
}

function About({action}){
 const [info,setInfo]=R.useState(null)
 const url='https://github.com/citizenll/codex-powertools'
 const link=(label,href)=><a className="pt-about-btn" href={href} target="_blank" rel="noopener noreferrer">{label}{icon('open_in_new',14)}</a>
 return <section className="pt-stack">
 <div className="pt-card pt-row" style={{flexWrap:'wrap',gap:8}}>
 <span className="pt-about-head">{link('Codex PowerTools',url)}<span className="pt-about-ver">v<span data-testid="agy-about-version">{version}</span></span></span>
 <div className="pt-about-actions"><button type="button" className="pt-about-btn" disabled={info?.busy} onClick={async()=>{setInfo({busy:true});setInfo(await action('check'))}}>{info?.busy?'正在检查…':'检查更新'}</button>{link('发布页',url+'/releases/latest')}</div>
 </div>
 {info&&!info.busy&&<div className="pt-card" role="status">{info.error||(info.newer?'发现新版本 '+info.tag:'已是最新稳定版 · '+info.tag)}
 {info.newer&&<><p style={{whiteSpace:'pre-wrap'}}>{info.notes}</p><p>停止启动脚本后，在安装目录运行 .\update.ps1，再启动 .\start.ps1。</p></>}</div>}
 <h3>更新日志</h3>
 {changes.trim().split(/^## /m).slice(1).map(entry=>{const [title,...lines]=entry.trim().split('\n');return <article className="pt-card" key={title}><strong>{title}</strong><ul style={{listStyle:'disc',paddingLeft:20,lineHeight:1.8}}>{lines.filter(x=>x.startsWith('- ')).map(x=><li key={x}>{x.slice(2)}</li>)}</ul></article>})}
 </section>
}
