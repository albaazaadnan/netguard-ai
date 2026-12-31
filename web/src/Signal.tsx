import {useEffect, useRef, useState} from 'react'
import {Pause, Play} from 'lucide-react'
import {drawGlobe} from './globe'

export function Signal(){
  const ref=useRef<HTMLCanvasElement>(null)
  const time=useRef(0)
  const [paused,pause]=useState(()=>matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(()=>{
    const motion=matchMedia('(prefers-reduced-motion: reduce)')
    const change=()=>pause(motion.matches)
    motion.addEventListener('change',change)
    return ()=>motion.removeEventListener('change',change)
  },[])
  useEffect(()=>{
    const canvas=ref.current!
    const ctx=canvas.getContext('2d')!

    let frame=0,last=0,visible=false
    const render=()=>drawGlobe(ctx,time.current)
    const tick=(now:number)=>{
      if(now-last>=15){
        time.current+=Math.min(55,now-last)/1000
        last=now
        render()
      }
      frame=requestAnimationFrame(tick)
    }
    const resize=new ResizeObserver(()=>{
      const ratio=Math.min(2,devicePixelRatio)
      canvas.width=canvas.clientWidth*ratio
      canvas.height=canvas.clientHeight*ratio
      const scale=canvas.width/600
      ctx.setTransform(scale,0,0,scale,canvas.width/2,canvas.height/2)
      render()
    })
    const view=new IntersectionObserver(([entry])=>{
      if(entry.isIntersecting===visible)return
      visible=entry.isIntersecting
      last=performance.now()
      if(visible&&!paused)frame=requestAnimationFrame(tick)
      else cancelAnimationFrame(frame)
    })
    resize.observe(canvas)
    view.observe(canvas)
    return ()=>{cancelAnimationFrame(frame);view.disconnect();resize.disconnect()}
  },[paused])
  return <div className="signal">
    <canvas ref={ref} role="img" aria-label="Rotating world map with illustrative network packets traveling between cities."/>
    <span className="globe-note">Illustrative network traffic</span>
    <button aria-label={paused?'Play network animation':'Pause network animation'} onClick={()=>pause(!paused)}>
      {paused?<Play/>:<Pause/>}
    </button>
  </div>
}
