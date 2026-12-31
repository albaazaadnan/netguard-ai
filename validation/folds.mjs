// Accelerate the greedy fold assignment used by scikit-learn 1.7.1.
// Each nonconflicting group contains exactly one label. Only its column changes.
// Preserve NumPy's summation order, even for near ties.
import {readFileSync, writeFileSync} from 'node:fs'
const k = Number(process.argv[2])
const totals = JSON.parse(process.argv[3])
const input = readFileSync(process.argv[4])
const groups = new Int32Array(input.buffer,input.byteOffset,input.length/4)
const result = new Uint8Array(groups.length/3)
const counts = new Float64Array(10*k)
const sizes = new Float64Array(k)
const sd = new Float64Array(10)
function deviation(c) {
  let mean=0, variance=0
  for(let j=0;j<k;j++) mean+=counts[c*k+j]/totals[c]
  mean/=k
  for(let j=0;j<k;j++){
    const diff=counts[c*k+j]/totals[c]-mean
    variance+=diff*diff
  }
  return Math.sqrt(variance/k)
}
function score(){
  const a=(sd[0]+sd[1])+(sd[2]+sd[3])
  const b=(sd[4]+sd[5])+(sd[6]+sd[7])
  return (a+b+sd[8]+sd[9])/10
}
for(let p=0;p<groups.length;p+=3){
  const index=groups[p], c=groups[p+1], amount=groups[p+2]
  let best=0, min=Infinity
  for(let j=0;j<k;j++){
    counts[c*k+j]+=amount
    sd[c]=deviation(c)
    counts[c*k+j]-=amount
    const value=score()
    if(value<min || (Math.abs(value-min)<=1e-8+1e-5*Math.abs(min) && sizes[j]<sizes[best])){
      min=value
      best=j
    }
  }
  counts[c*k+best]+=amount
  sizes[best]+=amount
  sd[c]=deviation(c)
  result[index]=best
}
writeFileSync(process.argv[5],result)
