import {createQuotaTracker} from './quota.mjs'
import {rateFor} from './cost.mjs'
export function estimateQuota(q,rows,history,prices={},now=Date.now()){
 const result=[]
 if(!q)return result
 for(const [used,min,reset] of q.windows){
 if(![300,10080].includes(min)||reset*1000<=now||!Number.isFinite(used))continue
 const start=reset*1000-min*60000
 const requests=rows.filter(r=>r[0]>start&&r[0]<=q.t).map(([timestampMs,model,,inputTokens,cacheReadTokens,outputTokens,,,,,cacheWriteTokens])=>({timestampMs,model,inputTokens,cacheReadTokens,outputTokens,cacheWriteTokens}))
 const rates=[...new Set(requests.map(r=>r.model))].map(m=>rateFor(m,prices))
 const tracker=createQuotaTracker('memory')
 const points=history.filter(([t,m,v,z,plan])=>t>start&&t<=q.t&&m===min&&z===reset&&plan===q.plan&&Number.isFinite(v)).sort((a,b)=>a[0]-b[0])
 const transitions=points.filter((p,i)=>!i||p[2]!==points[i-1][2]).slice(-15)
 let last
 for(const [t,,v] of [...transitions,[q.t,min,used]]){
 const bucket={bucketId:min===10080?'codex-weekly':'codex-5h',window:min===10080?'weekly':'5h',remainingFraction:1-v/100,resetTimeMs:reset*1000}
 last=tracker.observe([{displayName:'Codex',buckets:[bucket]}],requests,rates,t,'',{pricingMode:'standard'}).estimates[0]
 }
 if(last)result.push(last)
 }
 return result
}
