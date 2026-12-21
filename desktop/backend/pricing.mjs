// Read only public standard API token rates. Never forward local identifiers,
// account data, cookies or keys to a price source.
export const source='https://developers.openai.com/api/docs/pricing.md'
const columns=['input','output','cached input','30m write','12h write']
const header=['model',...['short','long'].flatMap(size=>columns.map(c=>size+' context '+c))]
function unit(text){
  if(/^[-–—]$/.test(text))return null
  if(!/^\$\d{1,6}(?:\.\d{1,10})?$/.test(text))throw Error('Bad pricing unit')
  return Number(text.slice(1))
}
export function parseRates(doc,now=Date.now()){
  if(typeof doc!=='string'||doc.length>1024*1024)throw Error('Invalid price document')
  const limit=Number(doc.match(/up to ([\d,]+) input tokens/i)?.[1]?.replaceAll(',',''))
  const table=doc.split(/^### Standard pricing data\s*$/mi)[1]?.split(/^[#]{2,4} /m)[0]
  if(!table||!Number.isSafeInteger(limit)||limit<1000||limit>100000000||!/\bper 1M tokens\b/i.test(doc))throw Error('Price format changed')
  const rates=Object.create(null)
  let mode=0
  for(const line of table.split(/\r?\n/)){
    if(!line.startsWith('|'))continue
    const [raw,...cells]=line.trim().slice(1,-1).split('|').map(s=>s.trim())
    if(raw.toLowerCase()==='model'){
      const title=[raw,...cells].join('|').toLowerCase()
      mode=title===header.join('|')?10:title==='model|input|output|cached input'?3:0
      continue
    }
    const m=raw.replace(/\s+\(<[\d,]+K context length\)$/i,'')
    if(!mode||!/^(?:gpt-|o\d|codex-)[a-z0-9.-]*$/i.test(m))continue
    if(cells.length!==mode||rates[m])throw Error('Incomplete or duplicate row')
    const a=cells.map(unit)
    if(a[0]==null||a[1]==null)throw Error('Missing token price')
    rates[m]={short:mode===3?[...a,null,null]:a.slice(0,5),long:mode===10&&a[5]!=null&&a[6]!=null?a.slice(5):null}
  }
  // Codex-specific prices are in a separate grouped table. Do not take its
  // Fast or Batch equivalents if the Standard section has moved.
  const grouped=doc.match(/^Standard\s+### Grouped Pricing Table data\s+(\| Category \| Model \| Input \| Output \| Cached input \| 30m write \| 12h write \|(?:\r?\n\|[^\n]+)+)/mi)?.[1]
  for(const line of (grouped||'').split(/\r?\n/)){
    if(!line.startsWith('| Codex |'))continue
    const [,m,...cells]=line.trim().slice(1,-1).split('|').map(s=>s.trim())
    if(!/^[a-z0-9.-]+$/.test(m)||rates[m]||cells.length!==5)continue
    const short=cells.map(unit)
    if(short[0]!=null&&short[1]!=null)rates[m]={short,long:null}
  }
  const entries=Object.values(rates)
  if(entries.length<5||!entries.some(r=>r.long)||!entries.some(r=>!r.long))throw Error('Missing standard prices')
  return {checked:now,limit,rates}
}
export async function fetchRates(fetcher=fetch){
  const response=await fetcher(source,{headers:{Accept:'text/markdown'},redirect:'error',credentials:'omit',signal:AbortSignal.timeout(12000)})
  if(!response.ok||Number(response.headers.get('content-length'))>1024*1024)throw Error('Pricing unavailable')
  const chunks=[]
  let length=0
  for await (const part of response.body){
    length+=part.length
    if(length>1024*1024)throw Error('Price document too large')
    chunks.push(part)
  }
  return parseRates(Buffer.concat(chunks).toString('utf8'))
}
