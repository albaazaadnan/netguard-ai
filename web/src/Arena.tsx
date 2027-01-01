import {Check,ChevronDown,ChevronLeft,ChevronRight,CircleAlert,Shuffle} from 'lucide-react'
import {ganBaseline,choices,detectors,evaluateFlow,type Outcome} from './arena/engine'
import {Lab} from './arena/Lab'
import {count} from './study'

function formatScore(value:number,probability=false){
  // WASM sigmoid can stray by one float32 step near 0 or 1.
  // Keep the original value for the decision and parity check.
  if(probability&&value<1e-6)return '< 0.000001'
  if(probability&&value>1-1e-6)return '> 0.999999'
  if(value===0||value===1)return String(value)
  if(value<.0001)return value.toExponential(3)
  return String(Number(value.toPrecision(8)))
}

function duration(us:number){
  return us>=1000000?Number((us/1000000).toFixed(3))+' s':us>=1000?us/1000+' ms':us+' µs'
}

function decision(outcome:Outcome,index:number){
  const model=detectors[index]
  const result=outcome.decisions[index]
  return <>
    <div className={'verdict '+(result.attack?'attack':'normal')}>{result.attack?'Attack':'Normal'}</div>
    <span className="comparison">{result.correct?<Check/>:<CircleAlert/>}
      {result.correct?'Correct':result.attack?'False alarm':'Missed attack'}
    </span>
    <dl>
      <div><dt>{model.measure}</dt><dd>{formatScore(result.score,model.measure==='Probability')}</dd></div>
      <div><dt>{index===3?'Optimized threshold':'Alert threshold'}</dt><dd title={String(model.threshold)}>{model.inclusive?'≥':'>'} {formatScore(model.threshold)}</dd></div>
    </dl>
    {index===3&&<small className="gan-note">Baseline at {formatScore(ganBaseline)} · {result.score>ganBaseline?'Attack':'Normal'}</small>}
  </>
}

export function Arena(){
  return <Lab evaluate={evaluateFlow} size={choices.length} initial={2}
    description="Choose a recorded flow and see how four models classify it."
    controls={({index,select,shuffle,busy})=>{
      const flow=choices[index]
      return <>
        <div className="flow-controls">
          <label htmlFor="flow-input">Recorded flow</label>
          <div>
            <button aria-label="Previous flow" disabled={busy} onClick={()=>select(index-1)}><ChevronLeft/></button>
            <div className="flow-choice">
              <select aria-label="Recorded flow" disabled={busy} id="flow-input" value={index} onChange={e=>select(Number(e.target.value))}>
                {choices.map((f,i)=><option key={i} value={i}>Flow {f.id} / {choices.length}</option>)}
              </select><ChevronDown/>
            </div>
            <button aria-label="Next flow" disabled={busy} onClick={()=>select(index+1)}><ChevronRight/></button>
            <button aria-label="Random flow" title="Random flow" disabled={busy} onClick={shuffle}><Shuffle/></button>
          </div>
        </div>
        <dl className="readouts">
          <div><dt>Protocol</dt><dd>{flow.protocol}</dd></div>
          <div><dt>Duration</dt><dd>{duration(flow.durationUs)}</dd></div>
          <div><dt>Packets</dt><dd>{count(flow.packets)}</dd></div>
          <div><dt>Bytes</dt><dd>{count(flow.bytes)}</dd></div>
        </dl>
      </>
    }}
    result={decision}
    summary={outcome=><div className="truth">Ground truth <strong>{outcome.label==='BENIGN'?'Benign':'Attack · '+outcome.label}</strong>
    <span>{outcome.held?'Held-out family':'Known class'}</span></div>}
  />
}
