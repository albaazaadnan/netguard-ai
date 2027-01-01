import {EvaluationNote} from './EvaluationNote'
import {PacketField} from './PacketField'
import {useEffect, useRef, useState} from 'react'
import {ArrowDown, ArrowRight, ArrowUp} from 'lucide-react'
import {AppHeader} from './AppHeader'
import {Signal} from './Signal'
import {accuracy, count, reported} from './study'
import results from './study-results.json'
import './landing.css'

const days=[['Mon',371624],['Tue',322078],['Wed',496641],['Thu',362076],['Fri',547557]] as const
const detectors=[
  ['XGBoost','Decision trees check features such as packet size and timing. Their combined score determines whether to raise an alert.'],
  ['MLP','A neural network learns patterns from labeled examples of normal traffic and attacks.'],
  ['Autoencoder','A network trained on benign flows tries to reconstruct each input. A large reconstruction error triggers an alert.'],
  ['GAN','A discriminator learns to distinguish benign flows from generated examples. It flags flows that look unlike real benign traffic.']
]
const total=reported.withheld.attacks
const hits=detectors.map((_,i)=>results.held.reduce((sum,row)=>sum+row.hits[i],0))

function jump(id:string){
  const target=document.getElementById(id)
  target?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
  target?.focus({preventScroll:true})
}

// Small conceptual diagrams, not the literal number of neurons or trees.
function Diagram({index}:{index:number}){
  const sizes=[[1,2,4,8],[4,6,6,3,1],[6,4,2,4,6],[4,6,4,4,4,4,1]][index]
  const layers=sizes.map((n,i)=>Array.from({length:n},(_,j)=>({
    x:20+i*220/(sizes.length-1),y:72+(j-(n-1)/2)*(index===0?15:21)
  })))
  const nodes=layers.flat()
  return <svg className="diagram" aria-hidden="true" viewBox="0 0 260 144">
    {layers.slice(1).map((layer,i)=><g key={i}>
      {layer.map((to,j)=>layers[i].map((from,k)=>index===0&&Math.floor(j/2)!==k?null:
        <line key={j+'-'+k} x1={from.x} x2={to.x} y1={from.y} y2={to.y}
          stroke={j===0&&k===0?'var(--green)':'#b8d6c9'} strokeWidth={index===0?1.6:1}/>))}
    </g>)}
    {nodes.map(({x,y},i)=><circle key={i} cx={x} cy={y} r={index===0?4:4.6}
      stroke="var(--green)" strokeWidth="1.5" fill={i===0||x===240||index===2&&x===130?'var(--green)':'white'}/>)}
  </svg>
}

function DailyChart(){
  return <figure className="daily">
    <figcaption>Recorded flows per day</figcaption>
    {days.map(([day,n])=><div key={day}>
      <span>{day}</span><div className="track"><div style={{width:100*n/547557+'%'}}/></div><span>{count(n)}</span>
    </div>)}
  </figure>
}

function FamilyChart(){
  const [selected,choose]=useState(-1)
  const row=results.held[selected]
  const n=row?.n??total
  return <figure className="family">
    <figcaption><label htmlFor="family">Attacks detected</label>
      <select id="family" value={selected} onChange={e=>choose(Number(e.target.value))}>
        <option value={-1}>All six families</option>
        {results.held.map(({label},i)=><option key={label} value={i}>{label}</option>)}
      </select>
    </figcaption>
    <div aria-live="polite">
      {detectors.map(([name],i)=>{
        const detected=(row?.hits??hits)[i]
        return <div className="score" key={name}>
          <div><span>{name}{i===2&&<EvaluationNote/>}</span><span>{detected} / {n}</span></div>
          <div className="track"><div style={{transform:'scaleX('+detected/n+')'}}/></div>
        </div>
      })}
    </div>
  </figure>
}

export function Landing(){
  const root=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    const observer=new IntersectionObserver(entries=>{
      entries.forEach(entry=>{
        if(entry.intersectionRatio>=.1)entry.target.classList.add('visible')
        else if(!entry.isIntersecting)entry.target.classList.remove('visible')
      })
    },{threshold:[0,.1]})
    root.current?.querySelectorAll('figure,.diagrams>div,.hero,.try,.split').forEach(el=>observer.observe(el))
    return ()=>observer.disconnect()
  },[])
  return <div ref={root} className="study">
    <AppHeader jump={jump}/>
    <main tabIndex={-1}>
      <section className="wrap hero" id="intro" tabIndex={-1}>
        <div className="lead">
          <h1>Can AI achieve<br/><em>{accuracy} accuracy</em><br/>and still miss every<br/>unseen attack?</h1>
          <p>We tested four intrusion detectors on familiar traffic and six rare attack families withheld from the study’s training split.</p>
          <button className="explore" onClick={()=>jump('Dataset')}>Explore the study <ArrowDown/></button>
        </div>
        <Signal/>
      </section>
      <section className="chapter" id="Dataset" tabIndex={-1}>
        <div className="wrap paired">
          <div><span className="chapterNo">01 / Dataset</span>
            <h2>Five days of network traffic</h2>
            <p>The {reported.dataset} dataset records <strong>{count(days.reduce((a,[,v])=>a+v,0))} flows</strong>. Each flow summarizes a conversation between two devices, including how long it lasted and how much data moved.</p>
          </div>
          <DailyChart/>
        </div>
      </section>
      <section className="chapter" id="Preprocessing" tabIndex={-1}>
        <div className="wrap paired">
          <div><span className="chapterNo">02 / Preprocessing</span>
            <h2>How we built the test</h2>
            <p>We removed invalid records and groups with conflicting labels. That left <strong>2,008,833 flows</strong>. We kept identical inputs together when splitting the data.</p>
          </div>
          <div className="split">
            <h3>Familiar traffic</h3>
            <p>We trained and tuned the classifiers, then tested them on {count(reported.known.total)} separate flows from the same classes.</p>
            <h3>Unseen attacks</h3>
            <p>We set aside {total} attacks from six rare families. Their attack labels stayed out of training, though related attempts were labeled benign.</p>
          </div>
        </div>
      </section>
      <section className="chapter" id="Models" tabIndex={-1}>
        <div className="wrap"><span className="chapterNo">03 / Models</span>
          <h2>Four ways to spot an attack</h2>
          <div className="diagrams">{detectors.map(([name,intro],i)=><div key={name}>
            <Diagram index={i}/><h3>{name}</h3><p>{intro}</p>
          </div>)}</div>
        </div>
      </section>
      <section className="chapter" id="Results" tabIndex={-1}>
        <div className="wrap paired">
          <div><span className="chapterNo">04 / Results</span>
            <h2>What {accuracy} missed</h2>
            <p>XGBoost classified {accuracy} of familiar test flows correctly. On the separate set of {total} unseen attacks, <strong>both XGBoost and the MLP missed every one.</strong></p>
            <p>The GAN flagged {hits[3]} attacks at the optimized threshold, up from {results.held.reduce((n,r)=>n+r.baselineHits,0)} at baseline. The Autoencoder flagged {hits[2]}.</p>
          </div>
          <FamilyChart/>
        </div>
      </section>
      <section className="chapter try"><PacketField/><div className="wrap">
        <h2>Try it yourself</h2>
        <p>Pick a recorded flow and see how each detector responds.</p>
        <a className="launch" href="#arena">Launch App <ArrowRight/></a>
      </div></section>
    </main>
    <footer className="wrap"><span>NetGuard AI · ENSA Tétouan</span><button onClick={()=>jump('intro')}>Back to top <ArrowUp/></button></footer>
  </div>
}
