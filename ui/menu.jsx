import React,{useRef,useId,useLayoutEffect} from 'react'
import style from './menu.css'
export {style}
// Host primitives used by the upstream Select.
export function kT({children}){
 const [trigger,list]=children
 const ref=useRef(null),popup=useRef(null),id=useId()
 const items=()=>Array.from(popup.current.querySelectorAll('[role=option]'))
 function place(){
 const box=ref.current.getBoundingClientRect(),p=popup.current
 const above=box.top-10,below=innerHeight-box.bottom-10
 const flip=below<Math.min(320,p.scrollHeight+2)&&above>below
 p.style.maxHeight=Math.max(36,Math.min(320,flip?above:below))+'px'
 p.style.left=Math.max(5,box.right-p.offsetWidth)+'px'
 p.style.top=(flip?box.top-4-p.offsetHeight:box.bottom+4)+'px'
 }
 function open(){
 const p=popup.current
 if(p.matches(':popover-open')){p.hidePopover();return}
 p.showPopover({source:ref.current});place()
 const selected=p.querySelector('[aria-selected=true]')||items()[0]
 selected?.focus({preventScroll:true});selected?.scrollIntoView({block:'nearest'})
 }
 useLayoutEffect(()=>{
 const a=ref.current,p=popup.current
 const update=()=>{if(p.matches(':popover-open'))place()}
 const sync=e=>a.setAttribute('aria-expanded',String(e.newState==='open'))
 const outside=e=>{if(!e.composedPath().includes(a)&&!e.composedPath().includes(p))p.hidePopover()};document.addEventListener('pointerdown',outside,true);p.addEventListener('beforetoggle',sync)
 window.addEventListener('resize',update)
 const root=p.getRootNode()
 const scroll=e=>{if(e.target!==p)update()}
 root.addEventListener('scroll',scroll,true)
 return ()=>{document.removeEventListener('pointerdown',outside,true);window.removeEventListener('resize',update);root.removeEventListener('scroll',scroll,true);p.removeEventListener('beforetoggle',sync)}
 },[])
 function key(e){
 const a=items(),pos=a.indexOf(e.target)
 if(['Escape','Tab'].includes(e.key)){
 popup.current.hidePopover();ref.current.focus({preventScroll:true})
 if(e.key==='Escape'){e.stopPropagation();e.preventDefault()}return
 }
 const i={ArrowDown:(pos+1)%a.length,ArrowUp:(pos+a.length-1)%a.length,Home:0,End:a.length-1}[e.key]
 if(i!=null){e.stopPropagation();e.preventDefault();a[i]?.focus()}
 }
 return <>{React.cloneElement(trigger.props.children,{ref,'aria-haspopup':'listbox','aria-expanded':false,'aria-controls':id,onPointerDown:e=>{if(popup.current.matches(":popover-open"))ref.current.dataset.closing="1"},onClick:()=>{if(ref.current.dataset.closing){delete ref.current.dataset.closing;popup.current.hidePopover()}else open()},onKeyDown:e=>{if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();open()}}})}
 <div ref={popup} id={id} className="codex-pt-menu" popover="manual" role="listbox" aria-label={trigger.props.children.props['aria-label']} onKeyDown={key} onClick={e=>{if(e.target.closest('[role=option]')){popup.current.hidePopover();ref.current.focus({preventScroll:true})}}}>{list.props.children}</div></>
}
export function lT({children}){return children}
export function mT({children}){return children}
export function nT({selected,children,...rest}){
 return <button {...rest} role="option" type="button" tabIndex={-1} aria-selected={selected}><span>{children}</span>{selected&&<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.35"><path d="M3 8l3.2 3.2L13 4.5"/></svg>}</button>
}

