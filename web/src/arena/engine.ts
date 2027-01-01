import {loadLab} from '../inference/live.mjs'
import results from '../study-results.json'
import flows from '../flows.json'


export const ganBaseline=results.ganBaseline
export const detectors=[
  {name:'XGBoost',measure:'Probability',threshold:.5,inclusive:false},
  {name:'MLP',measure:'Probability',threshold:.5,inclusive:true},
  {name:'Autoencoder',measure:'Reconstruction MSE',threshold:results.aeThreshold,inclusive:false},
  {name:'GAN',measure:'Anomaly score',threshold:results.ganThreshold,inclusive:false}
] as const

// These fields alone are available to the selector. No class names or split hints.
export const choices=flows.map((flow,i)=>({...flow,id:String(i+1).padStart(2,'0')}))

function classify(scores:number[]){
  if(scores.length!==detectors.length||!scores.every(Number.isFinite))throw Error('Invalid model outputs')
  return detectors.map(({inclusive,threshold},i)=>{
    const score=scores[i]
    return {score,attack:inclusive?score>=threshold:score>threshold}
  })
}

let engine: ReturnType<typeof loadLab> | undefined
function live(){
  return engine??=loadLab().catch(error=>{
    engine=undefined
    throw error
  })
}

export async function evaluateFlow(index:number){
  const lab=await live()
  const {scores,label,held}=await lab.flow(index)
  const decisions=classify(scores).map(d=>({...d,correct:d.attack===(label!=='BENIGN')}))
  return {decisions,label,held}
}

export const families=results.held.map(({label,n})=>({label,n}))
export async function evaluateFamily(index:number){
  const {label,n}=families[index]
  const lab=await live()
  const scores=await lab.family(index,label,n)
  if(scores.length!==n)throw Error('Incomplete family')
  const hits=detectors.map(()=>0)
  for(const row of scores)classify(row).forEach(({attack},model)=>{if(attack)hits[model]++})
  return {hits,baseline:scores.filter(row=>row[3]>ganBaseline).length}
}
export type Outcome=Awaited<ReturnType<typeof evaluateFlow>>
