// SubagentSectionHeader and context list ported from agy-powertools/native-ui.js (MIT).
import React from 'react'
import {createRoot} from 'react-dom/client'
import {flushSync} from 'react-dom'
import style from './subagents.css'
const h=React.createElement,uiText=t=>t
const tokens=n=>n==null?'—':n>=1e6?(n/1e6).toFixed(2)+'M':n>=1000?(n/1000).toFixed(1)+'k':String(n)
const moneyText=n=>n<.01?'<$0.01':'$'+n.toFixed(2)
const resolveRoutingInfo=()=>({})
const dq=()=> <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor"><rect x="2" y="4" width="12" height="10" rx="3"/><path d="M8 1v3M5 8v2m6-2v2M0 8h2m12 0h2"/></svg>
function adapt(r){
 const usedPercent=r.window&&r.last!=null?+(100*r.last/r.window).toFixed(1):null
 return {meta:{id:r.id,title:r.name,status:r.indexOnly||r.closed?'killed':r.active?'running':'done'},stats:{
 modelName:r.model,shortModel:r.model,missing:r.indexOnly,costUsd:r.cost,
 contextWindow:{usedPercent,usedTokens:r.last,maxTokens:r.window,compactions:r.compact},
 telemetry:{totalTokens:r.total,cacheHitPercent:r.input?+(r.cache/r.input*100).toFixed(1):null,tps:r.speed?.toFixed(1)}}}
}
export function renderAgents(panel,rows,speed,scroll){
 const node=document.createElement('div')
 node.className='pt-agents'
 panel.append(node)
 const root=createRoot(node)
 const sum=k=>rows.reduce((n,r)=>n+(r[k]||0),0)
 const incomplete=rows.some(r=>r.indexOnly)
 flushSync(()=>root.render(<><style>{style}</style><hr/>
 {Boolean(speed)&&<div className="pt-agent-summary"><span>子智能体合计{incomplete?'（含索引）':''}</span><strong>{tokens(sum('total'))} Token</strong></div>}
 {Boolean(speed)&&!incomplete&&<div className="pt-agent-summary"><span>{sum('steps')} 次请求</span><span>输出 {tokens(sum('output'))}</span>{rows.every(r=>r.cost!=null)&&<span>参考 {moneyText(sum('cost'))}</span>}</div>}
 <AgentList subEntries={rows.map(adapt)}/></>))
 node.querySelector('.pt-agent-scroll').scrollTop=scroll
 return root
}

    function SubagentSectionHeader({ label, count, testId }) {
      return h('div', { className: 'flex items-center gap-1.5 text-compact text-muted-foreground leading-none', style: { height: 18 }, 'data-testid': testId },
        typeof dq === 'function' ? h('span', { className: 'inline-flex items-center justify-center shrink-0 opacity-85 leading-none', style: { transform: 'translateY(-1px)' } }, h(dq, { name: 'smart_toy', size: 14 })) : null,
        h('span', { className: 'font-medium leading-none' }, label),
        count > 0 && h('span', {
          className: 'inline-flex items-center justify-center min-w-[16px] h-[16px] px-1 rounded-full bg-secondary text-secondary-foreground tabular-nums leading-none',
          style: { fontSize: 10.5 }
        }, String(count)));
    }

function AgentList({subEntries}){
 return h('div', { className: 'flex flex-col px-2 pt-1 pb-1.5 gap-2', 'data-testid': 'agy-subagent-contexts' },
            h(SubagentSectionHeader, { label: uiText('子智能体上下文', 'Subagents'), count: subEntries.length }),
            h('div', { className: 'pt-agent-scroll flex flex-col gap-2 max-h-48 overflow-y-auto' },
              ...subEntries.map(({ meta, stats: s }) => {
                const scw = s.contextWindow || {}, stel = s.telemetry || {};
                const pct = Math.min(100, Math.max(0, scw.usedPercent ?? 0));
                const barColor = scw.usedPercent >= 95 ? 'var(--error)' : scw.usedPercent >= 80 ? 'var(--warning)' : 'var(--primary)';
                const dotColor = meta.status === 'running' ? 'var(--primary)' : meta.status === 'killed' ? 'var(--muted-foreground)' : 'var(--success)';
                const subRouting = resolveRoutingInfo(s.modelName, s.responseModel, s.routingKind, s.routingBadge);
                const subTip = `${meta.title}${s.modelName ? ` (${s.modelName})` : ''}${s.responseModel ? `\n${uiText('实际返回', 'Actual response')}: ${s.responseModel}` : ''}`;
                return h('div', {
                  key: meta.id, title: subTip,
                  'data-testid': `agy-subagent-ctx-${meta.id}`,
                  
                  className: 'pt-agent-item flex flex-col gap-1 w-full text-left rounded-md px-1.5 py-1 hover:bg-secondary/70 transition-colors cursor-pointer'
                },
                  h('div', { className: 'flex items-center justify-between gap-2 text-compact tabular-nums' },
                    h('div', { className: 'flex items-center gap-1.5 min-w-0' },
                      h('span', { style: { width: 6, height: 6, borderRadius: 9999, flexShrink: 0, background: dotColor } }),
                      h('span', { className: 'truncate font-medium text-foreground', 'data-pt-tip': subTip }, meta.title),
                      s.shortModel && h('span', {
                        className: 'inline-flex items-center',
                        style: { fontSize: 'var(--text-xs)', padding: '0 4px', borderRadius: 4, background: 'var(--secondary)', color: 'var(--muted-foreground)', flexShrink: 0 },
                        'data-pt-tip': s.responseModel ? `${uiText('实际返回', 'Actual response')}: ${s.responseModel}${subRouting.kind === 'variant' ? `\n${uiText('同族路由变体（多为灰度或分档）', 'Same-family routing variant (often rollout or tiering)')}` : ''}` : undefined
                      },
                        s.shortModel,
                        subRouting.kind === 'variant' && h('span', {
                          'data-testid': 'agy-subagent-routing-badge',
                          'data-routing': 'variant',
                          className: 'font-mono',
                          style: { marginLeft: 4, paddingLeft: 4, borderLeft: '1px solid color-mix(in srgb, currentColor 22%, transparent)', fontSize: 9.5, opacity: 0.78 }
                        }, subRouting.badge)),
                      subRouting.kind === 'mismatch' && h('span', {
                        'data-testid': 'agy-subagent-routing-badge',
                        'data-routing': 'mismatch',
                        'data-pt-tip': `${uiText('实际返回', 'Actual response')}: ${s.responseModel}`,
                        style: { fontSize: 9.5, padding: '0 4px', borderRadius: 4, background: 'color-mix(in srgb, var(--warning) 16%, transparent)', color: 'var(--warning)', flexShrink: 0 }
                      }, uiText('异族返回', 'Cross-family model')),
                      scw.compactions > 0 && h('span', { style: { fontSize: 'var(--text-xs)', padding: '0 4px', borderRadius: 9999, background: 'var(--secondary)', color: 'var(--muted-foreground)', flexShrink: 0 }, 'data-pt-tip': uiText(`已压缩 ${scw.compactions} 次`, `Compacted ${scw.compactions}x`) }, `${scw.compactions}`)),
                    scw.usedPercent != null && h('span', { className: 'font-medium text-foreground whitespace-nowrap shrink-0' }, `${scw.usedPercent}%`)),
                  s.missing ? h('span',{className:'text-muted-foreground'},'仅有索引，缺少请求日志') : scw.usedTokens!=null && h('div', { className: 'flex items-center gap-2 tabular-nums' },
                    h('div', { style: { flex: 1, height: 4, borderRadius: 9999, overflow: 'hidden', background: 'var(--secondary)' } },
                      h('div', { style: { width: `${pct}%`, height: '100%', background: barColor, borderRadius: 9999 } })),
                    h('span', { style: { fontSize: 'var(--text-xs)' }, className: 'text-muted-foreground whitespace-nowrap shrink-0' }, scw.maxTokens ? `${tokens(scw.usedTokens)} / ${tokens(scw.maxTokens)}` : tokens(scw.usedTokens))),
                  h('div', { className: 'flex items-center flex-wrap gap-x-2.5 gap-y-0.5 tabular-nums text-muted-foreground', style: { fontSize: 'var(--text-xs)' } },
                    !stel.totalTokens && h('span',null,'暂无用量'), stel.totalTokens > 0 && h('span', null, `${uiText('总 ', 'Total ')}${tokens(stel.totalTokens)}`),
                    stel.cacheHitPercent != null && h('span', null, `${uiText('缓存 ', 'Cache ')}${stel.cacheHitPercent}%`),
                    stel.tps != null && h('span', null, `${stel.tps} tok/s`),
                    s.costUsd != null && s.costUsd > 0 && h('span', null, moneyText(s.costUsd))));
              })))
}