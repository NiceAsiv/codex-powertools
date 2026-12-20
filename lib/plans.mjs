// Codex labels from codex-rs/tui/src/subscription.rs
const levels={
 prolite:100,pro100:100,pro:200,pro200:200,promax:500,pro500:500
}
const names={free:'Free',go:'Go',plus:'Plus',team:'Business',business:'Business',selfservebusinessprolite:'Business Premium',selfservebusinessusagebased:'Business',enterprise:'Enterprise',ent26:'Enterprise',enterprisecbpautomation:'Enterprise (Automation)',enterprisecbpusagebased:'Enterprise',edu:'Edu'}
export function planOf(tier={}){
 const id=String(tier?.id||tier?.name||'').toLowerCase().replace(/[^a-z0-9]/g,'')
 const level=Object.hasOwn(levels,id)?levels[id]:null
 if(level)return {id,family:'pro',style:'pro'+level,label:'Pro '+level,level}
 if(!Object.hasOwn(names,id))return null
 const label=names[id],family=label.split(' ')[0].toLowerCase()
 return {id,family,label,style:id==='selfservebusinessprolite'?'premium':family}
}
