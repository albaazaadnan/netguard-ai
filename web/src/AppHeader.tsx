import {ArrowLeft,ArrowUpRight,Github,Menu,X} from 'lucide-react'
import {useEffect,useRef,useState} from 'react'
import {Wordmark} from './Wordmark'

export function RepositoryLink({compact=false}:{compact?:boolean}){
  return <a href="https://github.com/albaazaadnan/netguard-ai" target="_blank" rel="noopener noreferrer"
    className="repository" aria-label="NetGuard AI on GitHub" title="NetGuard AI on GitHub">
    <Github aria-hidden="true"/>{!compact&&<> GitHub <ArrowUpRight/></>}
  </a>
}

export const pages={
  arena:'Model Arena',
  'zero-day':'Zero-Day Lab',
  research:'Research Explorer',
  about:'About'
}
export type Page=keyof typeof pages
const sections=['Dataset','Preprocessing','Models','Results']

type HeaderProps={active:Page,jump?:never}|{active?:never,jump:(id:string)=>void}

export function AppHeader({active,jump}:HeaderProps){
  const [open,show]=useState(false)
  const header=useRef<HTMLElement>(null)
  const toggle=useRef<HTMLButtonElement>(null)
  const close=()=>show(false)
  useEffect(()=>{
    if(!open)return
    header.current?.querySelector<HTMLElement>('nav :is(a,button)')?.focus()
    const outside=(e:PointerEvent)=>{if(!header.current?.contains(e.target as Node))show(false)}
    const wide=matchMedia('(min-width:901px)')
    const reset=()=>show(false)
    document.addEventListener('pointerdown',outside)
    wide.addEventListener('change',reset)
    return ()=>{
      document.removeEventListener('pointerdown',outside)
      wide.removeEventListener('change',reset)
    }
  },[open])
  return <header className="mast" ref={header}
    onBlur={e=>{if(e.relatedTarget&&!e.currentTarget.contains(e.relatedTarget))close()}}
    onKeyDown={e=>{
      if(e.key==='Escape'&&open){close();toggle.current?.focus()}
    }}>
    <div className="wrap">
      {jump?<button className="wordmark" aria-label="NetGuard AI home" onClick={()=>{close();jump('intro')}}><Wordmark/></button>:
        <a className="wordmark" aria-label="NetGuard AI home" href="#"><Wordmark/></a>}
      <nav id="navigation" aria-label={active?'Application':'Study sections'} className={open?'expanded':''}>
        {jump?sections.map(label=>
          <button key={label} onClick={()=>{close();jump(label)}}>{label}</button>):
          Object.entries(pages).map(([id,label])=>
            <a key={id} href={'#'+id} aria-current={id===active?'page':undefined} onClick={close}>{label}</a>)}
      </nav>
      <div className="mast-actions">
      {active?<a className="study-link" href="#"><ArrowLeft/> Back to study</a>:
        <a className="launch" href="#arena">Launch App <ArrowUpRight/></a>}
      <RepositoryLink compact/>
      </div>
      <button className="toggle" ref={toggle} aria-label={active?'Application menu':'Study menu'} aria-controls="navigation"
        aria-expanded={open} onClick={()=>show(!open)}>{open?<X/>:<Menu/>}</button>
    </div>
  </header>
}
