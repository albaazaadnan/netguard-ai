import {useEffect,useRef,useState} from 'react'
import './motion.css'

// Visual timing is independent of model execution. Never estimate inference time.
const duration=1750
export function useFlowMotion(){
  const [moving,setMoving]=useState(false)
  const timer=useRef<number|undefined>(undefined)
  useEffect(()=>()=>window.clearTimeout(timer.current),[])
  function start(){
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)return
    setMoving(true)
    timer.current=window.setTimeout(()=>setMoving(false),duration)
  }
  return {start,moving,timing:{'--flight':duration+'ms'} as React.CSSProperties}
}

function Trace({path}:{path:string}){
  return <>
    <path className="wire" d={path}/>
    <path className="packet" d={path} pathLength="100"/>
  </>
}

export function Branches(){
  return <div className="branches" aria-hidden="true">
    <svg viewBox="0 0 900 88" preserveAspectRatio="none">
      {[112.5,337.5,562.5,787.5].map(x=>{
        const bend=x<450?-30:30
        return <Trace key={x} path={`M450 0 V12 Q450 37 ${450+bend} 37 H${x-bend} Q${x} 37 ${x} 64 V88`}/>
      })}
    </svg>
    <span/><span/><span/><span/>
  </div>
}

// Diagrams show the structure of each approach, not literal layer widths.
const diagrams=[
  [[0],[-44,44],[-66,-22,22,66],[-77,-55,-33,-11,11,33,55,77]],
  [[-60,-20,20,60],[-80,-48,-16,16,48,80],[-80,-48,-16,16,48,80],[-42,0,42],[0]],
  [[-80,-48,-16,16,48,80],[-54,-18,18,54],[-18,18],[-54,-18,18,54],[-80,-48,-16,16,48,80]],
  [[-60,-20,20,60],[-80,-48,-16,16,48,80],...Array.from({length:4},()=>[-54,-18,18,54]),[0]]
]

export function ModelDiagram({model}:{model:number}){
  const layers=diagrams[model]
  const step=106/(layers.length-1)
  return <svg className="model-graph" viewBox="-108 0 216 136" aria-hidden="true">
    {layers.map((nodes,i)=><g key={i} style={{'--stage':i/(layers.length-1)} as React.CSSProperties}>
      {nodes.map((x,j)=>layers[i+1]?.map((next,k)=>{
        if(model===0 && Math.floor(k/2)!==j)return null
        return <line key={j+'-'+k} x1={x} y1={15+i*step} x2={next} y2={15+(i+1)*step} pathLength="1"/>
      }))}
    </g>)}
    {layers.map((nodes,i)=><g key={i} style={{'--stage':i/(layers.length-1)} as React.CSSProperties}>
      {nodes.map((x,j)=><circle key={j} className={i===0||i===layers.length-1||model===2&&i===2?'solid':''}
        cx={x} cy={15+i*step} r={model===0?5:4.8}/>)}
    </g>)}
  </svg>
}
