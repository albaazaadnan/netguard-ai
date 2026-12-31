import {ArrowRight,ArrowUpRight,FileText} from 'lucide-react'
import {AppHeader,RepositoryLink} from './AppHeader'
import './about.css'

const team=[
  {name:'Adnan Al Baaza',model:'XGBoost · Platform Design & Development',photo:'adnan-al-baaza.webp'},
  {name:'Hazem Douzi',model:'MLP · Global Preprocessing'},
  {name:'Ayoub El-Moujahid',model:'Autoencoder',photo:'ayoub-el-moujahid.webp'},
  {name:'Mohamed Errahmouni',model:'GAN'}
]

function Placeholder({name,index}:{name:string,index:number}){
  const initials=name.split(' ').map(word=>word[0]).join('')
  // Each segment continues the same wave across the team portraits.
  return <div className="portrait-placeholder" aria-hidden="true">
    <span>{initials}</span>
    <svg viewBox="0 0 240 264" preserveAspectRatio="none">
      {Array.from({length:28},(_,i)=>{
        const start=194+i*3
        const end=234-i*.4
        const path=index%2
          ? 'M-2 '+start+' C80 '+start+' 160 '+end+' 242 '+end
          : 'M-2 '+end+' C80 '+end+' 160 '+start+' 242 '+start
        return <path key={i} d={path}/>
      })}
    </svg>
  </div>
}

export function About(){
  return <div className="study arena about">
    <AppHeader active="about"/>
    <main className="wrap" tabIndex={-1}>
      <div className="arena-title">
        <div>
          <h1>About NetGuard AI</h1>
          <p>We built NetGuard AI to study how intrusion detectors respond to unfamiliar attacks. Compare three models on the same recorded traffic and see which attacks they catch or miss.</p>
        </div>
        <a href="#research">Explore the research <ArrowRight/></a>
      </div>
      <section aria-labelledby="team-heading" className="team">
        <div className="team-heading">
          <h2 id="team-heading">Meet the team</h2>
          <p>Big Data and Artificial Intelligence · ENSA Tétouan</p>
        </div>
        <ul>
          {team.map(({name,model,photo},i)=><li key={name}>
            <div className="portrait">
              {photo?<img src={'./team/'+photo} alt={name} decoding="async"/>:<Placeholder name={name} index={i}/>}
            </div>
            <h3>{name}</h3>
            <p>{model}</p>
          </li>)}
        </ul>
        <div className="project-credit">
          <p>Supervised by <strong>Dr. Anass Belcaid</strong></p>
          <p>The GAN is still in development. The labs currently include XGBoost, MLP and Autoencoder.</p>
        </div>
      </section>
    </main>
    <footer className="wrap">
      <span>Abdelmalek Essaâdi University · ENSA Tétouan</span>
      <div className="resources">
        <RepositoryLink/>
        <a href="./project-report-draft.pdf" target="_blank" rel="noopener noreferrer">
          <FileText/> Project report (PDF) · Draft <ArrowUpRight/>
        </a>
      </div>
    </footer>
  </div>
}
