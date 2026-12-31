// A fixed seed keeps the pattern stable across renders and screen sizes.
function dots(seed:number){
  const next=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const colors=['var(--green)','var(--trace)','#62d9a8','#a1eecd','#def9ea','white']
  return Array.from({length:380},(_,i)=>{
    const x=next()**1.45
    const y=next()
    const edge=Math.abs(y-.5)*2
    const size=(1.8+next()**3*18)*(1-.52*x)
    return <circle key={i} cx={x*(326+edge*66)} cy={y*366-3} r={size}
      fill={colors[Math.floor(next()*colors.length)]} opacity={(1-x*x)*(.5+.5*next())}/>
  })
}
// Move three layers per side instead of animating hundreds of individual circles.
const fields=[124,831].map(seed=>{
  const points=dots(seed)
  return [0,1,2].map(layer=><g key={layer}>{points.filter((_,i)=>i%3===layer)}</g>)
})

export function PacketField(){
  return <div className="packet-field" aria-hidden="true">
    {fields.map((field,i)=><svg key={i} viewBox="0 0 400 360" preserveAspectRatio="xMinYMid slice">
      <g className="packet-layers">{field}</g>
    </svg>)}
  </div>
}
