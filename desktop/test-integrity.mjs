// Isolated dashboard checks. No browser, session logs or account access.
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'

const read=file=>readFileSync(new URL(file,import.meta.url),'utf8')
const widget=read('widget.js')
const format=widget.slice(widget.indexOf('  const num='),widget.indexOf('  const clean='))
const prefs={unit:'exact',cli:false},noop=()=>''
let open=false
const view=runInNewContext(format+'\n'+read('dashboard.js')+`
  ;({overview,quotaPage,summarize,outcomeCounts,observedRate,filterRows,
     load(data,fail=false){report=data;failed=fail;range='all'}})
`,{
  locale:'zh',tx:k=>k,prefs,ico:noop,segments:noop,choice:noop,periods:{all:'全部时间'},
  extraSources:['cli'],enabledCount:()=>+prefs.cli,sourceNames:{desktop:'主会话',cli:'CLI'},
  modal:{querySelector:()=>({open})}
})
const now=Date.now()-1000,hour=3600000,base={s:0,t:now,model:'test'}
const usage={...base,input:100,output:20,total:120}
const issue=(kind,extra={})=>({...base,kind,...extra})
const quota={t:now,windows:[{min:300,used:50,reset:now+hour}]}
const sample={
  sessions:[{source:'desktop',project:'A'},{source:'cli',project:'B'}],
  at:now,pending:0,unreadable:0,integrity:{files:2,compressed:1,large:4,largeRecovered:4,skipped:0,
    malformed:0,duplicates:7,anomalies:2,excludedTiming:5},
  quota,currentQuota:true,quotas:{desktop:quota},
  rows:[{...usage,cached:85,cost:.25,ms:500,ttft:50},usage,issue('error'),issue('error',{turnOnly:true}),
    issue('retry'),issue('tool'),issue('connection')],
  outcomes:[issue('turn',{ok:true}),issue('turn',{ok:false}),issue('turn',{ok:null}),
    issue('tool',{ok:true,count:3}),issue('tool',{ok:false}),issue('turn',{s:1,ok:false}),
    issue('turn',{ok:true,t:now-2*hour,count:2})]
}
view.load(sample)
const stats=view.summarize(sample.rows)
assert.deepEqual([stats.count,stats.error,stats.retry,stats.total],[2,1,1,240])
assert.deepEqual([stats.avg,stats.peak,stats.timed,stats.firstSamples],[40,40,1,1])
assert.deepEqual([stats.hit,stats.cacheSamples,stats.priced,stats.pricedTokens],[85,1,1,120])
assert.equal(view.summarize([usage]).cached,null)
assert.equal(view.summarize([{...usage,cached:0}]).hit,0)
assert.equal(view.summarize([{...usage,cached:101}]).hit,null)
assert.equal(view.outcomeCounts([now-hour,now]).turn.total,2)
assert.equal(view.observedRate(99.99),'&gt;99.9%')
const panel=view.overview()
assert.match(panel,/data-issue="turn"/)
assert.match(panel,/data-issue="error"[^>]*>1 /)
assert.match(panel,/66\.7%<\/b><small>2 \/ 3/)
assert.match(panel,/75\.0%<\/b><small>3 \/ 4/)
assert.match(panel,/120 \/ 240　50\.0%/)
assert.doesNotMatch(panel,/data-integrity open/)
open=true
view.load({...sample,pending:1,networkAvailable:false})
assert.match(view.overview(),/data-integrity open/)
assert.match(view.overview(),/未能读取连接日志/)
view.load({...sample,rows:[],outcomes:[]})
assert.equal((view.overview().match(/<b>—<\/b><small>—/g)||[]).length,3)
assert.doesNotMatch(view.overview(),/NaN|Infinity/)

function projection(changes={},failed=false){
  view.load({...sample,...changes},failed)
  return view.quotaPage().match(/class="quota-meta projection"[^>]*>([^<]+)/)?.[1]
}
assert.match(projection(),/480 Token$/)
assert.match(projection({rows:[sample.rows[0]]}),/240 Token · \$0\.50$/)
for(const changes of [
  {pending:1},{unreadable:1},{omitted:2},{integrity:{skipped:1}},{integrity:{malformed:1}},
  {currentQuota:false},{quotas:{desktop:{...quota,t:now+1}}},
  {quota:{...quota,t:now-5*hour}},{quota:{...quota,t:now+hour}},
  {quota:{t:now,windows:[{min:300,used:50,reset:now-1}]}},
  {quota:{t:now,windows:[{min:300,used:0.9,reset:now+hour}]}}
])assert.equal(projection(changes),undefined,JSON.stringify(changes))
assert.equal(projection({},true),undefined)
const mixed={rows:[usage,{...usage,s:1}]}
assert.equal(projection(mixed),undefined)
prefs.cli=true
assert.match(projection(mixed),/480 Token$/)
assert.equal(view.outcomeCounts([now-hour,now]).turn.total,3)
// Do not visit an old tail in a versioned index. Unsorted fixtures need a full scan.
const old={...base,t:now-6*hour},trap={get t(){throw Error('Read beyond selected window')}}
view.load({...sample,version:'sorted',rows:[usage,old,trap],outcomes:[sample.outcomes[0],old,trap]})
assert.equal(view.filterRows([now-hour,now]).length,1)
assert.equal(view.outcomeCounts([now-hour,now]).turn.total,1)
assert.match(view.quotaPage(),/240 Token/)
view.load({...sample,rows:[old,usage],outcomes:[old,sample.outcomes[0]]})
assert.equal(view.filterRows([now-hour,now]).length,1)
assert.equal(view.outcomeCounts([now-hour,now]).turn.total,1)
console.log('OK: rates, source and time scope, missing coverage, cached disclosure and quota safeguards')
