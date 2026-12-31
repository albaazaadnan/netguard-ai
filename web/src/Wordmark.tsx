export function Wordmark(){
  return <>
        <svg viewBox="0 0 36 36" aria-hidden="true">
          <path d="M6 6 30 30 M6 30 30 6" stroke="currentColor" strokeWidth="4.5"/>
          {[[6,6],[30,6],[6,30],[30,30],[18,18]].map(([x,y],i)=><circle key={i} cx={x} cy={y} r={i===4?7:5.6} fill="currentColor"/>)}
          <circle cx="18" cy="18" r="3" fill="white"/>
        </svg>NetGuard AI
  </>
}
