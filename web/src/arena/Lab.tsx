import {EvaluationNote} from '../EvaluationNote'
import {ArrowRight,Info,Play} from 'lucide-react'
import {type ReactNode} from 'react'
import {AppHeader} from '../AppHeader'
import {detectors} from './engine'
import {useArena} from './useArena'
import {Branches,ModelDiagram,useFlowMotion} from './FlowMotion'
import './view.css'


const intros=[
  'Combines decisions from many trees to estimate the probability of an attack.',
  'Looks for patterns across 86 inputs using a trained neural network.',
  'Rebuilds the flow and checks how much differs from the original.',
  'Checks how closely the flow resembles the benign traffic learned by the discriminator.'
]

type Controls={index:number,busy:boolean,select:(i:number)=>void,shuffle:()=>void}
type Props<T>={
  family?:boolean
  description:string
  size:number
  initial?:number
  evaluate:(index:number)=>Promise<T>
  controls:(props:Controls)=>ReactNode
  result:(outcome:T,model:number,index:number)=>ReactNode
  summary:(outcome:T,index:number)=>ReactNode
}

export function Lab<T>({family=false,description,size,initial,evaluate,controls,result,summary}:Props<T>){
  const {index,select,shuffle,run,state}=useArena(evaluate,size,initial)
  const motion=useFlowMotion()
  const busy=motion.moving||state.phase==='running'
  const done=!busy&&state.phase==='complete'
  const status=busy?'Running four models…':state.phase==='error'?'Run failed':done?'Computed in browser':'Ready'
  return <div className={family?'study arena zero-day':'study arena'}>
    <AppHeader active={family?'zero-day':'arena'}/>
    <main className="wrap" tabIndex={-1}>
      <div className="arena-title">
        <div><h1>{family?'Zero-Day Lab':'Model Arena'}</h1>
          <p>{description}</p>
        </div>
        {family?<a href="#arena">Try a single flow <ArrowRight/></a>:
          <a href="#zero-day">Explore held-out families <ArrowRight/></a>}
      </div>
      <div className="console" style={motion.timing} data-phase={motion.moving?'moving':busy?'waiting':done?'done':'idle'}>
        <div className="source-row">
          {controls({index,busy,select,shuffle})}
          <button className="launch run" disabled={busy} onClick={()=>{motion.start();void run()}}>
            {busy?<span className="running-icon"/>:<Play/>}
            {busy?'Running…':'Run in browser'}
          </button>
        </div>
        <Branches/>
        <div className="lanes" aria-busy={busy}>
          {detectors.map(({name},i)=><section className="lane" aria-label={name} key={name}>
            <div className="graph-pad"><ModelDiagram model={i}/></div>
            <div className="lane-body">
              <h2>{name}</h2>
              {done?<div className="decision">{result(state.outcome,i,index)}{i===2&&<EvaluationNote/>}</div>:<p>{intros[i]}</p>}
            </div>
          </section>)}
        </div>
        <div className="run-status" role="status">
          <span><i/>{status}</span>
          {done?summary(state.outcome,index)
          :!busy&&state.phase==='error'?<p role="alert">Inference failed. Check your connection and retry.</p>
          :<p>{busy?'Following traffic through each detector…':family?'Run the selected family to see which models raise an alert.':'Predictions and ground truth appear after you run the flow.'}</p>}
        </div>
      </div>
      <div className="arena-notes">
        <Info/>
        <p>All four models run in your browser. The first run downloads about 13 MB of model and runtime files.
        {' '}{family?'Training included 4,295 related attempts labeled benign.':'Examples illustrate individual decisions.'}</p>
      </div>
    </main>
  </div>
}
