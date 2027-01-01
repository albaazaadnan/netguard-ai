import {useState} from 'react'
import {ArrowRight} from 'lucide-react'
import {DetectorSelector} from './Methods'
import {count} from '../study'
import {detectors} from '../arena/engine'
import results from '../study-results.json'
import data from './figures.json'
import mlp from './mlp.json'
import {EvaluationNote} from '../EvaluationNote'

const pct=(ratio:number,digits=4)=>Number((100*ratio).toFixed(digits))+'%'
const sum=(values:number[])=>values.reduce((a,b)=>a+b,0)
const {curves,parts}=data

function ThresholdChoice({baseline,set}:{baseline:boolean,set:(value:boolean)=>void}){
  return <>
    <div className="model-switch" role="group" aria-label="GAN threshold">
      <button aria-pressed={!baseline} onClick={()=>set(false)}>Optimized</button>
      <button aria-pressed={baseline} onClick={()=>set(true)}>Baseline</button>
    </div>
    <p className="caption">Alert when 1 − D(x) exceeds {(baseline?results.ganBaseline:results.ganThreshold).toPrecision(8)}. Lowering the threshold catches more attacks and increases false alarms.</p>
  </>
}

function Roc({model,baseline}:{model:number,baseline:boolean}){
  const {auc,points}=curves[model]
  const {tp,tn,fp,fn}=baseline?results.baseline:results.original[model]
  return <div className="roc">
    <svg viewBox="0 0 300 216" role="img" aria-label={'ROC curve for '+detectors[model].name+', area '+auc.toFixed(8)}>
      {[0,.25,.5,.75,1].map(t=><g key={t} fill="currentColor">
        <path d={'M44 '+(174-160*t)+'h240 M'+(44+240*t)+' 14v160'} stroke="var(--line)"/>
        <text x={44+240*t} y="189" textAnchor="middle">{100*t}%</text>
        <text x="36" y={178-160*t} textAnchor="end">{100*t}%</text>
      </g>)}
      <path d="M44 174L284 14" stroke="currentColor" strokeDasharray="4 4"/>
      <polyline fill="none" stroke="var(--green)" strokeWidth="2" points={points.map(([x,y])=>(44+x*240)+','+(174-y*160)).join(' ')}/>
      <circle cx={44+240*fp/(fp+tn)} cy={174-160*tp/(tp+fn)} r="4" fill="var(--green)" stroke="white"/>
      <text x="164" y="210" textAnchor="middle">False alarm rate</text>
    </svg>
    <div><h3>ROC AUC {auc.toFixed(8)}</h3>
      <p>The curve shows attack recall vertically and false alarm rate horizontally as the alert threshold changes. The dot marks the selected threshold. The dashed line represents random guessing.</p>
      <p>Area under the curve (AUC) measures how well the model separates attacks from benign traffic across thresholds. A score of 1 means perfect separation on this test.</p>
    </div>
  </div>
}
export function Binary(){
  const [compare,setCompare]=useState(false)
  const [model,choose]=useState(0)
  const baseline=model===3&&compare
  const {tn,tp,fn,fp}=baseline?results.baseline:results.original[model]
  const total=tn+tp+fn+fp
  return <>
    <h2>Can the model recognize familiar attacks?</h2>
    <p>The full known-class test contains <strong>{count(total)} flows</strong> across nine attack labels and benign traffic. Each detector makes one decision per flow.</p>
    <DetectorSelector index={model} choose={i=>{choose(i);setCompare(false)}}/>
    {model===3&&<div><ThresholdChoice baseline={baseline} set={setCompare}/></div>}
    <div className="paper-figure" aria-live="polite">
      <h3>{detectors[model].name} · {model===2?<EvaluationNote/>:'Reproduced results'}</h3>
      <div className="score-stats">
        {['Accuracy','Precision','Recall','F1 score'].map((name,i)=>
          <div key={name}>{name}<strong>{pct([(tn+tp)/total,tp/(tp+fp),tp/(tp+fn),2*tp/(2*tp+fp+fn)][i])}</strong></div>)}
      </div>
      <table className="matrix" aria-label="Confusion matrix">
        <thead><tr><th>Actual label</th><th>Predicted benign</th><th>Predicted attack</th></tr></thead>
        <tbody>
          <tr><th>Benign</th><td>{count(tn)}<span>Correct</span></td><td>{count(fp)}<span>False alarms</span></td></tr>
          <tr><th>Attack</th><td>{count(fn)}<span>Missed</span></td><td>{count(tp)}<span>Detected</span></td></tr>
        </tbody>
      </table>
      <p className="caption">Of {count(tp+fn)} attacks, {count(fn)} went undetected. Of {count(tn+fp)} benign flows, {pct(fp/(tn+fp))} triggered a false alarm.</p>
    </div>
    <details><summary>ROC curve and decision threshold</summary><Roc model={model} baseline={baseline}/></details>
    <details><summary>How to read these metrics</summary>
      <p>Accuracy counts all correct predictions. Precision asks how often an alert is justified. Recall asks how many attacks triggered an alert. F1 is the harmonic mean of precision and recall.</p>
      <p>These full-test results include {results.excluded} inputs excluded from Model Arena because they matched training or validation examples after MLP preprocessing.</p>
    </details>
  </>
}

export function Multiclass(){
  const [selected,choose]=useState(0)
  const [model,setModel]=useState(0)
  const multi=model===0?data.multi:mlp
  const {labels,matrix}=multi
  const row=matrix[selected]
  const n=sum(matrix.map(sum))
  const errors=n-sum(matrix.map((r,i)=>r[i]))
  const tp=row[selected]
  const total=sum(row)
  const predicted=sum(matrix.map(r=>r[selected]))
  const portscan=labels.indexOf('Portscan')
  const infiltration=labels.indexOf('Infiltration - Portscan')
  const name=(i:number)=>labels[i]==='BENIGN'?'Benign':labels[i]
  return <>
    <h2>Which type of traffic was it?</h2>
    <p>We asked two classifiers to distinguish benign traffic from nine attack classes on the same <strong>{count(n)} test flows</strong>. The labs use separate binary detectors.</p>
    <DetectorSelector index={model} choose={setModel} multiclass/>
    <div className="paper-figure">
      <h3 aria-live="polite">{detectors[model].name} · {errors} classification errors</h3>
      <div className="score-stats">
        <div>Accuracy<strong>{pct(multi.accuracy)}</strong></div>
        <div>Macro F1<strong>{pct(multi.macroF1)}</strong></div>
      </div>
      {model===1&&<p>Of the {errors} errors, {count(matrix[portscan][infiltration])} were Portscan flows classified as Infiltration - Portscan.</p>}
      <label className="class-filter">Actual class
        <select value={selected} onChange={e=>choose(Number(e.target.value))}>
          {labels.map((label,i)=><option key={label} value={i}>{name(i)} ({count(sum(matrix[i]))})</option>)}
        </select>
      </label>
      <div aria-live="polite">
        <div className="score-stats">
          <div>Correct<strong>{count(tp)}</strong></div><div>Errors<strong>{total-tp}</strong></div>
          <div>Precision<strong>{pct(tp/predicted)}</strong></div><div>Recall<strong>{pct(tp/total)}</strong></div>
        </div>
        {tp===total?<p>All {count(total)} {name(selected)} flows were classified correctly.</p>:
          <div className="mistakes">
            <h4>Incorrect predictions for {name(selected)}</h4>
            {row.map((v,i)=>v&&i!==selected?<div key={i}><span>{name(i)}</span><strong>{count(v)}</strong></div>:null)}
          </div>}
      </div>
    </div>
    <details><summary>Where these scores come from</summary>
      <p>XGBoost results come from the exported ten-class test matrix. We reproduced both of Hazem Douzi’s ten-class MLP validation reports on 291,320 flows. The standard-scaled {mlp.checkpoint} checkpoint had the higher validation macro F1 ({pct(mlp.validationMacroF1.E0)} versus {pct(mlp.validationMacroF1.E1)} for E1).</p>
      <p>We then evaluated {mlp.checkpoint} on the shared test set. Its network has 86 inputs, hidden layers of 128 and 64 units, and ten outputs. We included both Portscan classes.</p>
    </details>
    <p className="caption">Macro F1 gives every class equal weight. This helps small classes count as much as the largest class. The six held-out families were outside this experiment.</p>
  </>
}

export function Held(){
  const [model,choose]=useState(0)
  const [compare,setCompare]=useState(false)
  const baseline=model===3&&compare
  const rows=results.held.map(r=>({...r,hits:baseline?[...r.hits.slice(0,3),r.baselineHits]:r.hits})).sort((a,b)=>b.n-a.n)
  const n=parts.zeroday.count
  const hits=sum(rows.map(r=>r.hits[model]))
  return <>
    <h2>What happens with unfamiliar attacks?</h2>
    <p>We withheld six rare attack labels from the global training split. All <strong>{count(n)} test flows</strong> here are attacks, so we can measure recall. Measuring false alarms would require benign traffic too.</p>
    <DetectorSelector index={model} choose={i=>{choose(i);setCompare(false)}}/>
    {model===3&&<div><ThresholdChoice baseline={baseline} set={setCompare}/></div>}
    <div className="paper-figure" aria-live="polite">
      <h3>{detectors[model].name} · {hits} of {n} detected {model===2&&<EvaluationNote/>}</h3>
      <p>{pct(hits/n,2)} attack recall across all six families. {n-hits} flows went undetected.</p>
      <table className="families">
        <thead><tr><th>Family</th><th>Detected</th><th>Recall</th></tr></thead>
        <tbody>{rows.map(({label,n,hits})=><tr key={label}>
          <th>{label}</th><td>{hits[model]} / {n}</td><td>{pct(hits[model]/n,2)}</td>
        </tr>)}</tbody>
      </table>
    </div>
    <p className="caption">{model!==2&&'Training included related attempts labeled benign. '}Small families have uncertain recall estimates. One missed Heartbleed flow changes recall by about nine percentage points.</p>
    <a href="#zero-day" className="lab-link">Explore a family in Zero-Day Lab <ArrowRight/></a>
  </>
}
