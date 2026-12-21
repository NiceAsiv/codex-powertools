// Match the Codex desktop page irrespective of title, not a prewarmed quick-chat window.
export function desktopPages(targets){
  const pages=targets.filter(t=>{
    if(t.type!=='page'||!/^[a-f0-9]+$/i.test(t.id)||!/^app:\/\/-\/index\.html(?:[?#]|$)/i.test(t.url))return false
    const route=new URL(t.url).searchParams.get('initialRoute')||''
    return !/^\/(avatar-overlay|chatgpt\/quick-chat(?:-prewarm)?)(?:[/?#]|$)/i.test(route)
  })
  return pages.sort((a,b)=>Number(b.url==='app://-/index.html')-Number(a.url==='app://-/index.html'))
}
