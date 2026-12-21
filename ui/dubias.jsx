import React from 'react'
let command,update
globalThis.__ptDubiasCommand=()=>{
 if(!update)return null
 const next=command||{}
 command=null
 return next
}
let latest
globalThis.__ptDubiasReceive=value=>{latest=value;update?.(value)}
export function Dubias(){
 const [state,set]=React.useState(latest)
 const [waiting,wait]=React.useState(false)
 React.useEffect(()=>{update=value=>{set(value);wait(false)};return ()=>{update=null;command=null}},[])
 const {id,t,job={}}=state||{},r=job.result
 function send(){command={action:job.busy?'stop':'start',id,model:t?.model};wait(true)}
 return <div className="pt-stack">
 <section className="pt-pref-group"><h3>Dubias · 模型指纹检测</h3>
 <div className="pt-codex-setting">
 <div className="pt-row"><div><strong>{t?.model||(!state?'正在识别当前会话…':'未找到可检测的 OpenAI 会话')}</strong>
 <p className="pt-muted">{t?['当前会话最近生效的设置',t.effort,t.tier==='priority'?'Fast':''].filter(Boolean).join(' · '):'请先在左侧打开已有回复的 Codex 会话。'}</p></div>
 <button className="pt-button-secondary" disabled={waiting||(!t&&!job.busy)} onClick={send}>{waiting?'处理中…':job.busy?'停止检测':'一键检测'}</button></div>
 <div className="pt-row"><div>使用本机 Codex 登录 · 3 次临时请求<p className="pt-muted">检测会消耗额度。仅发送数字挑战，不附带当前对话。首次使用需下载参考库，回答在本地评分。</p></div></div>
 </div></section>
 {job.status&&<section className="pt-pref-group"><h3 aria-live="polite">{job.status} · {job.model}{job.start?' · '+new Date(job.start).toLocaleString():''}{job.seconds!=null?' · '+job.seconds+' 秒':''}</h3>
 {r&&<div className="pt-codex-setting">
 <div className="pt-row"><div>{{scored:'最接近 · '+r.results[0]?.display_name,partial:'样本不足，仅展示初步排名',not_model:'数字序列特征异常，无法判断',unscorable:'有效数字不足，无法评分'}[r.decision]}<p className="pt-muted">有效样本 {r.used} / 3 · 参考库 {r.date.slice(0,10)}</p></div><span className="pt-muted">排名分数 / 置信度</span></div>
 {r.results.map((item,i)=><div className="pt-row" key={item.model}><span>{i+1}　{item.display_name||item.model}</span><span>{item.score.toFixed(3)}　/　{item.probability==null?'—':(item.probability*100).toFixed(1)+'%'}</span></div>)}
 </div>}</section>}
 <p className="pt-muted">检测对象为本机 Codex CLI 使用相同模型设置发起的新请求。参考库仅提供相似度排名，不能证明历史回复的模型身份或实际路由。</p>
 </div>
}
