import {ChevronDown} from 'lucide-react'
import {Lab} from './arena/Lab'
import {detectors,evaluateFamily,families} from './arena/engine'
import './arena/family.css'

const explanations:Record<string,string>={
  Botnet:'An infected device communicates with a network of machines under an attacker’s control.',
  Heartbleed:'A flaw in OpenSSL can expose sensitive information from a server’s memory.',
  Infiltration:'An intruder gains access to a device inside a private network.',
  'Web Attack - Brute Force':'Repeated login attempts try to guess a user’s password.',
  'Web Attack - SQL Injection':'Malicious input changes a database query made by a web application.',
  'Web Attack - XSS':'A vulnerable website lets untrusted scripts run in a visitor’s browser.'
}

type FamilyOutcome=Awaited<ReturnType<typeof evaluateFamily>>
function familyResult({hits,baseline}:FamilyOutcome,model:number,index:number){
  const {n}=families[index]
  const detected=hits[model]
  const recall=detected*100/n
  return <>
    <div className={'verdict '+(detected?'normal':'attack')}>{detected} of {n} detected</div>
    <div className="recall-bar" aria-hidden="true"><div style={{width:recall+'%'}}/></div>
    <dl>
      <div><dt>Missed</dt><dd>{n-detected}</dd></div>
      <div><dt>Attack recall</dt><dd>{Number(recall.toFixed(2))}%</dd></div>
    </dl>
    {model===3&&<small className="gan-note">Optimized · Baseline detected {baseline} of {n}</small>}
  </>
}

function summary({hits}:FamilyOutcome){
  const alerted=detectors.filter((_,i)=>hits[i]>0).map(model=>model.name)
  return <div className="truth"><strong>{alerted.length?alerted.join(', ')+' flagged this family.':'No model raised an alert.'}</strong>
    Recall is the share of attack flows detected.</div>
}

export function ZeroDay(){
  return <Lab family evaluate={evaluateFamily} size={families.length}
    description="Six rare attack families had too few examples to train on reliably. We held their attack labels out of the shared training set to see which models could still flag them. That’s what “zero-day” means here."
    controls={({index,busy,select})=>{
      const {label,n}=families[index]
      return <>
        <div className="family-picker">
          <label htmlFor="held-family">Held-out family</label>
          <div className="flow-choice">
            <select id="held-family" value={label} disabled={busy}
              onChange={event=>select(families.findIndex(f=>f.label===event.target.value))}>
              {families.map(f=><option key={f.label}>{f.label}</option>)}
            </select><ChevronDown/>
          </div>
        </div>
        <div className="family-context">
          <strong>{n} attack flows</strong>
          <p>{explanations[label]}</p>
        </div>
      </>
    }}
    result={familyResult}
    summary={summary}
  />
}
