import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const read=p=>fs.readFileSync(p,'utf8')
const pkg='dist/'
const fonts=JSON.parse(read('dist/fonts.json'))
const icon=name=>JSON.parse(read('assets/icons.json'))[name]
const html=`<!DOCTYPE html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>PowerTools · 嵌入预览</title><style>
*{box-sizing:border-box}body{margin:0;background:#fff;color:#151617;font:400 14px/20px "PowerTools Inter","PingFang SC","PowerTools Noto SC","Noto Sans SC",sans-serif;font-synthesis:none}
header{display:flex;justify-content:space-between;padding:20px 24px;align-items:center}
header span{border-radius:14px;background:#f3f4f6;padding:4px 10px;color:#606162;font-size:12px}
main{width:min(880px,calc(100% - 32px));position:fixed;left:50%;bottom:24px;transform:translateX(-50%)}
footer{padding:16px;border-radius:24px;border:1px solid #e1e3e7;background:white;box-shadow:0 2px 8px #1111}
.tip{text-align:center;margin-bottom:10px;color:#606162;font-size:12px}body:has([data-powertools-inline]:hover) .tip{visibility:hidden}
.placeholder{margin:0 4px 26px;color:#777b80}
.controls,.flex,.tools,.model{display:flex;align-items:center}
.tools,.model{gap:9px}.controls{justify-content:space-between;gap:4px}.flex{gap:10px}
.tools>svg,.left{width:18px;height:18px}.model{font-weight:500;color:#343739}.model svg{width:13px;height:13px}
.send{display:grid;place-items:center;width:32px;height:32px;border-radius:50%;background:#151617;color:white}
.send svg{width:17px;height:17px}
@media(max-width:440px){.tools>svg,.model span{display:none}.flex{gap:5px}.model{font-size:12px}.tip{font-size:11px}}
header{height:42px;padding:0 18px;border-bottom:1px solid #e7e8eb}
header span{font:400 12px/16px "PowerTools Inter","PowerTools Noto SC",sans-serif}
aside{padding:18px 12px;position:fixed;inset:42px auto 0 0;width:210px;background:#f3f4f6}
aside button{font:inherit;cursor:pointer;background:none;color:inherit;border:0;border-radius:10px;display:flex;align-items:center;gap:9px;padding:0 9px;height:36px}
aside svg{width:17px;height:17px}
aside [aria-current]{background:white;--nav-item-height:36px}
aside button:hover{background:white}
@media(min-width:960px){main{left:calc(50% + 105px);width:min(860px,calc(100% - 270px))}}
@media(max-width:959px){aside{position:static;display:flex;width:max-content;gap:8px;padding:5px;background:white}aside button:not([data-powertools-entry]){display:none}}
body.dark{background:#1b1b1e;color:#f3f3f4}body.dark aside{background:#171719}body.dark aside button:hover,body.dark aside [aria-current],body.dark footer{background:#29292c}body.dark header{border-color:#39393c}
</style><header data-app-shell-titlebar-content><b>Codex</b><span>本地预览 · 示例数据</span></header>
<aside data-sidebar-nav-list>
<button>${icon('plus')}新聊天</button>
<button>${icon('clock')}自动化</button>
<button data-sidebar-destination="builtin:skills">${icon('squares-four')}插件</button>
</aside>
<main data-codex-composer-root data-composer-placement="thread" data-above-composer-conversation-id="019bfe00-0000-7000-8000-010000000001"><p class="tip">悬停查看上下文或速度，单击固定卡片</p>
<footer data-composer-surface-variant="preview"><div class="placeholder">向 Codex 发送消息</div>
<div class="controls" data-composer-footer-responsive><div class="flex"><div class="left">${icon('plus')}</div>
<span><span class="model" data-composer-navigation-target="reasoning">GPT-5.4 <span>高</span> ${icon('caret-down')}</span></span>
</div><div class="tools col-start-3">${icon('microphone')}<div class="send" data-composer-navigation-target="send">${icon('arrow-up')}</div></div>
</div></footer></main>
<script>
const assets=${JSON.stringify(fonts)};
const demo={id:document.querySelector('main').dataset.aboveComposerConversationId}
const rates=[95.2,63,150,138,115,62,180,150,74,120,62,70,177,146.3]
const hits=[93,90,95,93,92,89,93,94,94,91,96,93,93,94.9]
const replies=rates.map((speed,i)=>({speed,cache:hits[i],tokens:380+i*20,model:'gpt-5.4'}))
const series=rates.map((speed,i)=>({speed:speed*.5,cache:hits[i],tokens:1600}))
let stamp=1700000000000
const sample={status:'ok',session_id:demo.id,events:rates.map((s,i)=>({t:new Date(stamp+=Math.round(1600000/s)).toISOString(),turn_id:'test',input_tokens:81605,cached_input_tokens:77443,output_tokens:1600,reasoning_output_tokens:820,total_tokens:83205,context_window:258400,turn_output_tokens:i*1600}))}
const groups=[['消息',71600,[['用户消息',6300],['助手消息',21200],['工具返回',44100]]],['系统提示',3300,[['基础指令',2900],['运行环境',400]]],['系统工具',4110,[['工具说明',4110]]],['子智能体',1260],['技能',1720],['插件',1215]]
const details={context:{total:83205,categories:groups.map(([label,tokens,list])=>({label,tokens,children:(list||[]).map(([label,tokens])=>({label,tokens}))}))},speed:{last:83205,series,body:{series:replies,count:26,avg:119,peak:209.1,p95:180},model:'gpt-5.4',steps:42,turns:26,avg:70.5,peak:104.5,total:2613728,elapsed:779000,tools:168000,ttft:3400,output:29651,thought:11640,calls:19,compact:0,errors:0,retries:0}}
// Synthetic prices and history are scoped to the demo. No access to the user's preferences.
const memory=new Map([
  ['codex-powertools.display.v1',JSON.stringify({range:'cycle'})],
  ['codex-powertools.prices.v1','{}']
])
const pt=((localStorage)=>(X_SCRIPT)(assets))({getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)})
const hour=3600000,now=Date.now()
const snapshot={t:now,plan:'Pro',windows:[{min:10080,used:34.8,reset:now+72*hour},{min:300,used:13.4,reset:now+2*hour}]}
function historySample(){
  const rows=[]
  for(let i=0;i<680;i++){
    const model=['gpt-5.4','gpt-5.4-mini','gpt-5.3-codex'][i%11<7?0:i%11<10?1:2]
    const t=now-(i%8*12+((i*17)%239)/32+Math.cos(i/19)*1.6+2)*hour
    const input=30000+(i*181)%80000,output=600+(i*173)%2600
    const s=i%23===2?4:i%13===1?3:i%9<5?0:i%9<8?1:2
    const body=i%3===0?{bodyTokens:Math.floor(output*.73),bodyMs:output*5+i}:{}
    rows.push({model,s,t,input,output,total:input+output,cached:Math.floor(input*.932),ms:output*9+i,ttft:1480+i,...body})
  }
  Object.assign(rows[0],{cached:0,alert:'缓存清空',previousHit:93.2})
  for(let i=1;i<=2;i++)rows.push({kind:i===1?'error':'retry',reason:i===1?'请求超时':'自动重试',s:0,t:now-10*i*hour,model:'gpt-5.4'})
  rows.push({kind:'tool',reason:'命令失败',exit:2,s:0,t:now-2*hour,model:'gpt-5.4'},
    {kind:'connection',reason:'连接中断',s:0,t:now-4*hour,model:'gpt-5.4'})
  const sessions=['Compass','Orbit','Atlas','Compass','Orbit'].map((project,i)=>({
    project,label:'demo-0'+i,current:!i,source:['desktop','desktop','cli','agent','review'][i],cli:i===2
  }))
  const outcomes=[['turn',true,86],['turn',false,1],['tool',true,217],['tool',false,1]].map(([kind,ok,count])=>({kind,ok,count,t:now-2*hour,s:0,model:'gpt-5.4'}))
  const integrity={files:5,compressed:2,large:7,largeRecovered:7,duplicates:4,skipped:0,malformed:0,anomalies:0,excludedTiming:0}
  return {at:now,rows:rows.sort((a,b)=>b.t-a.t),quota:snapshot,quotas:{desktop:snapshot},currentQuota:true,sessions,
    pending:0,unreadable:0,networkAvailable:true,integrity,outcomes}
}
const priceSample=${read('assets/openai-prices.json')}
let holdDemo=false
setInterval(()=>{
  if(holdDemo||!document.querySelector('[data-powertools-shell]'))return
  const {report,price}=pt.probe()
  if(report)pt.history(report,historySample())
  if(price)pt.pricing(price,priceSample)
},100)
const stats={...details.speed,window:258400,usage:sample.events.at(-1),quota:snapshot}
pt.receive(demo.id,'demo-v1',stats,details.context)
</script></html>`
fs.writeFileSync('Preview.html',html.replace('X_SCRIPT',()=>read(pkg+'renderer.js')))
