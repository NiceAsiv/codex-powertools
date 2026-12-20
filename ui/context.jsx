// Original context meter and expandable rows from agy-powertools (MIT).
import ctxOriginal from './context-original.css'
import ctxStyle from './context.css'
globalThis.__ptBreakdown=(el,d,tokens)=>{
 const root=createRoot(el.querySelector('#context-details'))
 const percent=n=>100*n/d.window
 const categories=[...d.detail.categories,{key:'free',label:'剩余空间',tokens:Math.max(0,d.window-d.detail.total),color:'var(--secondary)'}].map(c=>({...c,key:c.key||c.label,percent:percent(c.tokens),children:c.children?.map(ch=>({...ch,percent:percent(ch.tokens)}))}))
 const nonFreeCategories=categories.slice(0,-1).map((c,origIdx)=>({c,origIdx}))
 const displayCw={usedPercent:percent(d.detail.total)}
 const colorFor=c=>c.color,segmentWidthPct=c=>c.percent
 const contextCategoryName=x=>x,contextChildName=x=>x
 const ChevronIcon=()=> <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor"><path d="m4.5 3 3 3-3 3"/></svg>
 function Rows(){
 const [hoveredKey,setHoveredKey]=R.useState(null)
 const [expandedKeys,update]=R.useState(el.expandedKeys||{})
 const setExpandedKeys=fn=>{el.expandedKeys=fn(expandedKeys);update(el.expandedKeys)}
 return h(R.Fragment,null,h('style',null,ctxOriginal+ctxStyle),
 // ROWS
 )
 }
 flushSync(()=>root.render(<Rows/>))
 return root
}
