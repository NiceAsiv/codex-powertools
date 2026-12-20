import assert from 'node:assert/strict'
import {codexCost,rateFor} from './lib/cost.mjs'
import {estimateQuota} from './lib/estimate.mjs'
const model='gpt-6.3-astra',rates=[rateFor(model)]
function test(inputTokens,cacheReadTokens,outputTokens,expected,cacheWriteTokens=0){
 const value=codexCost({model,inputTokens,cacheReadTokens,outputTokens,cacheWriteTokens},rates)
 assert(Math.abs(value-expected)<1e-9,`${value} != ${expected}`)
}
test(1000,271000,500,.1364)
test(1001,271000,500,.262816)
test(1000,0,0,.009,500)
test(0,1000,0,.0004)
const t=Date.now(),q={t,windows:[[10,10080,Math.floor(t/1000)+86400],[20,300,Math.floor(t/1000)+7200]]}
const rows=Array.from({length:5},()=>[t-5000,model,'x',1000,0,100])
const est=estimateQuota(q,rows,[])
assert(Math.abs(est[0].estimateUsd-.6)<1e-9)
assert(Math.abs(est[1].estimateTokens-27500)<1e-6)
assert.equal(estimateQuota(q,rows.slice(0,2),[])[0].estimateUsd,null)
assert.equal(estimateQuota(q,[...rows,[t,'unpriced','x',1000,0,100]],[])[0].estimateUsd,null)
assert.equal(estimateQuota(q,rows,[],{},t+8*86400000).length,0)
console.log('9 checks passed')
