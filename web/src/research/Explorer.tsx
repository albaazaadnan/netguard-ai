import {useEffect,useRef} from 'react'
import {ArrowLeft,ArrowRight,ChevronDown} from 'lucide-react'
import {AppHeader} from '../AppHeader'
import {Dataset,Preparation,Models,Limits} from './Methods'
import {Binary,Multiclass,Held} from './Results'
import './explorer.css'

const chapters=[
  ['dataset','Dataset',Dataset,'Daily traffic files and reconstructed split manifest'],
  ['preprocessing','Preprocessing',Preparation,'Global preprocessing notebook 01 and split audit'],
  ['models','Model design',Models,'Training notebooks and saved checkpoint configurations'],
  ['binary','Binary results',Binary,'Python checkpoint evaluation on the full global test set'],
  ['multiclass','Multiclass results',Multiclass,'XGBoost notebook 05 and CSV exports · MLP notebook 04 and checkpoint evaluation'],
  ['held-out','Held-out attacks',Held,'Python checkpoint evaluation on the six withheld labels'],
  ['limits','Limitations',Limits,'Split audit, transformed-input checks and Chrome parity tests']
] as const
const href=(i:number)=>i===0?'#research':'#research/'+chapters[i][0]
const number=(i:number)=>String(i+1).padStart(2,'0')

export default function Explorer({topic}:{topic?:string}){
  const index=Math.max(0,chapters.findIndex(([key])=>key===topic))
  const [key,label,Page,source]=chapters[index]
  const section=useRef<HTMLElement>(null)
  useEffect(()=>{section.current?.focus({preventScroll:true})},[key])
  return <div className="study arena explorer">
    <AppHeader active="research"/>
    <main className="wrap" tabIndex={-1}>
      <div className="arena-title">
        <div><h1>Research Explorer</h1>
          <p>Follow the study from raw traffic to the attacks the models missed.</p>
        </div>
        <a href="#arena">Try Model Arena <ArrowRight/></a>
      </div>
      <div className="research-layout">
        <nav className="contents" aria-label="Research chapters">
          {chapters.map(([id,name],i)=><a key={id} href={href(i)} aria-current={i===index?'page':undefined}>
            <span>{number(i)}</span>{name}
          </a>)}
        </nav>
        <div className="flow-choice topic-picker">
          <select aria-label="Research chapter" value={index} onChange={e=>{location.hash=href(Number(e.target.value))}}>
            {chapters.map(([id,name],i)=><option key={id} value={i}>{number(i)} / {name}</option>)}
          </select><ChevronDown/>
        </div>
        <section className="reader" ref={section} key={key} aria-label={label} tabIndex={-1}>
          <div className="chapterNo">{number(index)} / {label}</div>
          <Page/>
          <div className="evidence-line">Source · {source}</div>
          <div className="turn-page">
            {index>0&&<a href={href(index-1)}><ArrowLeft/> {chapters[index-1][1]}</a>}
            {index<chapters.length-1?<a href={href(index+1)}>{chapters[index+1][1]} <ArrowRight/></a>
              :<a href="#zero-day">Try Zero-Day Lab <ArrowRight/></a>}
          </div>
        </section>
      </div>
    </main>
  </div>
}
