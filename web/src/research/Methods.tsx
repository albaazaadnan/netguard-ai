import {useState} from 'react'
import {count,reported} from '../study'
import {ModelDiagram} from '../arena/FlowMotion'
import {detectors} from '../arena/engine'
import data from './figures.json'

const {days,parts}=data
const total=days.reduce((n,d)=>n+d.total,0)
const metrics=['benign','attacks','removed'] as const
const maximum=Math.max(...days.map(d=>d.total))
export function Dataset(){
  const [selected,choose]=useState(-1)
  const rows=selected<0?days:[days[selected]]
  return <>
    <h2>Five days of network traffic</h2>
    <p>{reported.dataset} contains <strong>{count(total)} flows</strong>. Each flow summarizes a conversation between devices, from its duration to the number and size of packets.</p>
    <div className="paper-figure">
      <div className="figure-heading"><h3>Flows by day</h3>
        <button onClick={()=>choose(-1)} aria-pressed={selected===-1}>All days</button>
      </div>
      <div className="weekday-list">
        {days.map((day,i)=><button key={day.day} aria-pressed={selected===i} onClick={()=>choose(i===selected?-1:i)}>
          <span>{day.day}</span>
          <span className="stack">{metrics.map(metric=><span key={metric} className={'key-'+metric} style={{width:day[metric]*100/maximum+'%'}}/>)}</span>
          <span>{count(day.total)}</span>
        </button>)}
      </div>
      <div className="daily-summary" aria-live="polite">
        <strong>{days[selected]?.day??'All days'}</strong>
        {metrics.map((metric,i)=><div key={metric}><i className={'key-'+metric}/>{['Benign','Attack','Excluded'][i]}
          <strong>{count(rows.reduce((n,d)=>n+d[metric],0))}</strong></div>)}
      </div>
    </div>
    <p className="caption">Select a day to inspect its mix. Benign and attack counts use the study’s cleaned labels. Excluded flows appear separately.</p>
    <details><summary>What can a model see in a flow?</summary>
      <p>Packet lengths describe how much data moved. Gaps between packets capture timing. Protocols and connection flags describe how devices communicated. The classifiers use these measurements without reading message contents.</p>
    </details>
  </>
}

const partitions=[
  ['train','Training','Fit the classifiers'],['val','Validation','Tune the models'],
  ['test','Known-class test','Test familiar labels'],['zeroday','Held-out test','Test rare attack labels']
] as const
function Distribution(){
  const [index,choose]=useState(0)
  const split=parts[partitions[index][0]]
  return <details><summary>Class balance by partition</summary>
    <label className="class-filter">Partition
      <select value={index} onChange={e=>choose(Number(e.target.value))}>
        {partitions.map(([id,name],i)=><option key={id} value={i}>{name} ({count(parts[id].count)})</option>)}
      </select>
    </label>
    <table className="families" aria-label="Class balance">
      <thead><tr><th>Label</th><th>Flows</th><th>Share</th></tr></thead>
      <tbody>{Object.entries(split.labels).map(([label,n])=><tr key={label}>
        <th>{label==='BENIGN'?'Benign':label}</th><td>{count(n)}</td><td>{(100*n/split.count).toFixed(2)}%</td>
      </tr>)}</tbody>
    </table>
  </details>
}
export function Preparation(){
  return <>
    <h2>How the test was built</h2>
    <p>We removed <strong>{count(data.invalid)} invalid flows</strong> and <strong>{count(data.conflict)} flows with conflicting labels</strong>. That left {count(total-data.invalid-data.conflict)} records for the four partitions.</p>
    <div className="paper-figure">
      <h3>Where the retained flows went</h3>
      <div className="partition-list">
        {partitions.map(([id,name,reason])=><div key={id}><strong>{name}</strong><span>{reason}</span><span>{count(parts[id].count)}</span></div>)}
      </div>
      <p className="caption">We set aside six rare attack labels first. For the remaining traffic, identical cleaned inputs stayed together so the same vector could not appear in both training and testing.</p>
    </div>
    <Distribution/>
    <details><summary>Cleaning and feature engineering</summary>
      <p>We counted attempted attacks as benign, removed rows with nonfinite inputs and clipped negative length values to zero. When identical cleaned measurements carried different labels, we excluded the entire group.</p>
      <p>We added an ICMP indicator and converted protocol into four binary columns. This produced 86 features for XGBoost, the MLP and the GAN. The Autoencoder has its own input pipeline.</p>
    </details>
    <details><summary>How the grouped split works</summary>
      <p>StratifiedGroupKFold grouped identical inputs and aimed to preserve class balance. Five of seven folds formed the training set. A second split divided the remaining two folds into validation and test sets. Both used seed 42.</p>
      <p>Training still included 4,295 related attempts labeled benign. The <a href="#research/limits">limitations</a> explain what this means for unseen attacks.</p>
    </details>
  </>
}

const methods=[
  ['Boosted decision trees','Each tree adjusts the score left by earlier trees. A logistic function turns their combined score into an attack probability.',
    '86 encoded features','100 trees, maximum depth 6','Learning rate 0.1','Attack probability > 0.5'],
  ['A supervised neural network','The multilayer perceptron learns combinations of flow features from labeled examples. Its final sigmoid produces an attack probability.',
    '86 features with selected log transforms and standardization','86 → 128 → 64 → 1, ReLU hidden layers','Adam, learning rate 0.001, batch size 1,024','Attack probability ≥ 0.5'],
  ['Learning normal traffic','The Autoencoder compresses a benign flow and learns to rebuild it. A large mean squared error (MSE) between the input and reconstruction triggers an alert.',
    '83 standardized fields, including the daily record ID','83 → 128 → 64 → 32 → 16 and back to 83','Learning rate 0.001, batch size 1,024, 50 epochs','MSE > '+detectors[2].threshold.toFixed(8)+' (rounded)'],
  ['Adversarial training','A generator creates synthetic flows. The discriminator learns to separate them from real benign flows. At inference, only the discriminator runs. We subtract its output from one to get the anomaly score.',
    '86 features scaled with benign training minima and maxima, without clipping','86 → 256 → 128 → 128 → 128 → 128 → 1, ReLU hidden layers and sigmoid output','1,140,495 benign flows, 10 epochs, batch size 512','1 − D(x) > '+detectors[3].threshold+' (95th percentile on benign validation flows)']
]
export function DetectorSelector({index,choose,multiclass=false}:{index:number,choose:(i:number)=>void,multiclass?:boolean}){
  return <div className="model-switch" role="group" aria-label="Detector">
    {detectors.slice(0,multiclass?2:detectors.length).map(({name},i)=><button key={name} aria-pressed={i===index} onClick={()=>choose(i)}>{name}</button>)}
  </div>
}
export function Models(){
  const [model,choose]=useState(0)
  const [title,intro,...spec]=methods[model]
  return <>
    <h2>How each detector decides</h2>
    <p>Two classifiers learn from attack labels. The Autoencoder and GAN learn from benign traffic and flag unusual flows.</p>
    <DetectorSelector index={model} choose={choose}/>
    <div className="paper-figure" aria-live="polite">
      <div className="model-intro">
        <div className="graph-pad"><ModelDiagram model={model}/></div>
        <div><h3>{title}</h3><p>{intro}</p></div>
      </div>
      <dl className="model-facts">{spec.map((fact,i)=><div key={i}><dt>{['Input','Architecture','Training','Alert rule'][i]}</dt><dd>{fact}</dd></div>)}</dl>
    </div>
    <p className="caption">Diagrams illustrate the binary detectors.{model===3&&' We chose the threshold with the highest validation F1 among seven candidates, subject to a 5% false alarm limit. The baseline used the 99th percentile.'}{model===1&&' The MLP uses checkpoint E2-A in both labs.'}</p>
  </>
}

export function Limits(){
  return <>
    <h2>What the evidence supports</h2>
    <p>For each of the four binary detectors, Chrome and Python agreed across <strong>285,562 evaluation flows per model</strong>. Agreement checks the implementation. Whether the detectors generalize depends on the data.</p>
    <div className="limitations">
      <h3>Rare labels and related traffic</h3>
      <p>Training excluded six positive labels but included 4,295 related attempts as benign. Botnet accounts for 736 of the 887 held-out flows, so it heavily influences overall recall.</p>
      <h3>Duplicate inputs and identifiers</h3>
      <p>After binary MLP preprocessing, 56 known test inputs matched training or validation vectors. Model Arena excludes these. Research retains them to reproduce the full test. No held-out MLP input matched another partition.</p>
      <h3>Autoencoder results are exploratory</h3>
      <p>The Autoencoder was trained locally with its own preprocessing and split. Its original test covered 419,818 flows and reported 93.22% accuracy. We evaluated the saved model on the shared flows, but the original training and validation row lists were unavailable. We can’t rule out overlap. A daily record ID may also reveal collection order. Treat these results as exploratory when comparing detectors.</p>
    </div>
    <details><summary>How we checked sample alignment</summary>
      <p>Day and source row identify each record. We matched all 2,008,833 global group IDs, attempt flags and labels in order. Records within a duplicate group can share those fields.</p>
      <p>112 held-out rows shared a Flow ID with training. A connection can recur, so Flow ID alone cannot identify a sample. We cannot guarantee that every incident stayed within a single partition.</p>
    </details>
    <details><summary>What browser parity covers</summary>
      <p>Checks used 284,675 known-class flows and 887 held-out attacks. JavaScript evaluated the saved trees, and ONNX Runtime evaluated the neural models on prepared inputs. XGBoost scores matched exactly. Chrome and Python agreed on all decisions. In a separate native ONNX CPU check, one GAN score at the optimized threshold rounded up and triggered an extra alert.</p>
    </details>
  </>
}
