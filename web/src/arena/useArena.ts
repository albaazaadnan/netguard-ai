import {useRef,useState} from 'react'


type Run<T> = {phase:'idle'|'running'|'error'} | {phase:'complete',outcome:T}

// No animation clocks or display strings here. A reset invalidates pending work.
export function useArena<T>(evaluate:(index:number)=>Promise<T>,size:number,initial=0){
  const [index,setIndex]=useState(initial)
  const [state,setState]=useState<Run<T>>({phase:'idle'})
  const revision=useRef(0)

  function select(next:number){
    revision.current++
    setIndex((next+size)%size)
    setState({phase:'idle'})
  }
  function shuffle(){
    select(index+1+Math.floor(Math.random()*(size-1)))
  }
  async function run(){
    const token=++revision.current
    setState({phase:'running'})
    try{
      const outcome=await evaluate(index)
      if(token===revision.current)setState({phase:'complete',outcome})
    }catch{
      if(token===revision.current)setState({phase:'error'})
    }
  }
  return {index,state,select,shuffle,run}
}
