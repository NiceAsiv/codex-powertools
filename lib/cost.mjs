import {estimateCost,modelKey} from './pricing.mjs'
const baseline={"gpt-6.3-astra":[8,0.4,40,10],"gpt-6.2-astra":[8,0.4,40,10],"gpt-6.2-sol":[2,0.1,10,2.5],"gpt-6.1-terra":[1,0.05,5,1.25],"gpt-6.1-sol":[2,0.1,10,2.5],"gpt-6-astra":[10,1,50,12.5],"gpt-6-sol":[2,0.2,10,2.5],"gpt-6-luna":[0.1,0.01,0.5,0.125],"gpt-5.6-luna":[0.2,0.02,1.2,0.25]}
export function rateFor(name,prices={}){
 const model=modelKey(name),row=prices[model]||baseline[model]
 if(!row)return {model}
 const [input,cache,output,cacheWrite]=row
 return {model,input,cache,output,cacheWrite,source:'https://developers.openai.com/api/docs/models/'+model,long:{input:input*2,cache:cache*2,output:output*1.5,cacheWrite:cacheWrite*2}}
}
export function codexCost(request,rates){
 const r=rates.find(v=>v.model===modelKey(request.model))
 if(r?.input==null)return null
 const {inputTokens,cacheReadTokens,outputTokens,cacheWriteTokens=0}=request
 if(![inputTokens,cacheReadTokens,outputTokens,cacheWriteTokens].every(v=>Number.isFinite(v)&&v>=0)||cacheWriteTokens>inputTokens)return null
 const active=r.long&&inputTokens+cacheReadTokens>272000?{...r,...r.long}:r
 const total=estimateCost({...request,inputTokens:inputTokens-cacheWriteTokens},[active],{pricingMode:'standard'})
 return total==null?null:total+cacheWriteTokens*(active.cacheWrite??active.input)/1e6
}
