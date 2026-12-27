import http from 'node:http'

// Do not use the system proxy or any destination returned by CDP. The helper
// only reads these two fixed resources and builds its own page socket URL.
const local=new http.Agent({keepAlive:true,maxSockets:1,maxFreeSockets:1,timeout:3000})
export function validBrowserPath(value){
  return typeof value==='string'&&value.length===54&&/^\/devtools\/browser\/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value)
}
function readLocal(port,path,limit){
  return new Promise((resolve,reject)=>{
    const fail=()=>reject(Error('Invalid local response'))
    const req=http.get({host:'127.0.0.1',family:4,port,path,agent:local,signal:AbortSignal.timeout(3000)},res=>{
      res.on('error',fail)
      if(res.statusCode!==200||Number(res.headers['content-length'])>limit){
        res.destroy();fail();return
      }
      let length=0
      const chunks=[]
      res.on('data',chunk=>{
        length+=chunk.length
        if(length>limit){res.destroy();fail();return}
        chunks.push(chunk)
      })
      res.on('end',()=>{
        if(!res.complete||length>limit)return fail()
        try{resolve(JSON.parse(Buffer.concat(chunks)))}catch{fail()}
      })
    })
    req.on('error',error=>reject(Error('Local connection failed',{cause:error})))
  })
}

export async function verifiedPages(port,browserPath){
  if(!Number.isInteger(port)||port<1||port>65535||!validBrowserPath(browserPath))throw Error('Invalid local endpoint')
  const info=await readLocal(port,'/json/version',16384)
  if(info?.webSocketDebuggerUrl!=='ws://127.0.0.1:'+port+browserPath)throw Error('Local endpoint changed')
  return desktopPages(await readLocal(port,'/json/list',1024*1024))
}

// Kept self-contained so the same check runs in the target at evaluation time.
// The window may have navigated since /json/list was read.
export function isDesktopPage(href){
  if(typeof href!=='string'||!/^app:\/\/-\/index\.html(?:[?#]|$)/.test(href)||/[\r\n\t]/.test(href))return false
  const routes=new URL(href).searchParams.getAll('initialRoute')
  return routes.length<=1&&!/^\/(avatar-overlay|chatgpt\/quick-chat(?:-prewarm)?)(?:[/?#]|$)/i.test(routes[0]||'')
}
export function guardedExpression(expression){
  return '(()=>{if(!('+isDesktopPage.toString()+')(location.href))throw Error("Not the desktop page");return ('+expression+')})()'
}
export function desktopPages(targets){
  if(!Array.isArray(targets))throw Error('Invalid desktop target list')
  const pages=targets.filter(t=>t?.type==='page'&&typeof t.id==='string'&&/^[a-f0-9]{1,64}$/i.test(t.id)&&isDesktopPage(t.url))
  return pages.sort((a,b)=>Number(b.url==='app://-/index.html')-Number(a.url==='app://-/index.html'))
}
