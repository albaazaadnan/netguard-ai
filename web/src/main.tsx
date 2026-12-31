import {createRoot} from 'react-dom/client'
import {lazy,Suspense,useEffect,useState} from 'react'
import './theme.css'
import './app.css'
import './pickers.css'
import {pages,type Page} from './AppHeader'
import {Landing} from './Landing'
import {ZeroDay} from './ZeroDay'
import {Arena} from './Arena'
import {About} from './About'

const Explorer=lazy(()=>import('./research/Explorer'))

function currentRoute(){
  const [id,topic]=location.hash.slice(1).split('/')
  const page=Object.hasOwn(pages,id)?id as Page:undefined
  return {page,topic:page==='research'?topic:undefined}
}

function App(){
  const [{page,topic},setRoute]=useState(currentRoute)
  useEffect(()=>{
    const change=()=>setRoute(currentRoute())
    window.addEventListener('hashchange',change)
    return ()=>window.removeEventListener('hashchange',change)
  },[])
  useEffect(()=>{
    document.title=page?pages[page]+' · NetGuard AI':'NetGuard AI · Network intrusion detection'
    window.scrollTo(0,0)
    if(page!=='research')document.querySelector<HTMLElement>('main')?.focus({preventScroll:true})
  },[page,topic])
  switch(page){
    case 'zero-day': return <ZeroDay/>
    case 'arena': return <Arena/>
    case 'about': return <About/>
    case 'research': return <Suspense fallback={<div className="study" role="status">Loading research…</div>}>
      <Explorer topic={topic}/>
    </Suspense>
    default: return <Landing/>
  }
}
createRoot(document.getElementById('root')!).render(<App/>)
