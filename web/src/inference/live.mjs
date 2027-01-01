import {createBinaryPredictor} from './xgboost.mjs'

export async function loadLab() {
  const dir=new URL('./models/',document.baseURI).href
  const get=async name=>{
    const res=await fetch(dir+name)
    if(!res.ok)throw Error('Missing browser model asset')
    return res.json()
  }
  const [ort,rows,trees]=await Promise.all([
    import(/* @vite-ignore */ dir+'ort.wasm.min.mjs'),get('arena.json'),get('trees.json')
  ])
  const xgb=createBinaryPredictor(trees,rows.features)
  ort.env.wasm.numThreads=1
  const session=name=>ort.InferenceSession.create(dir+name+'.onnx',{executionProviders:['wasm']})
  const [mlp,ae,gan]=await Promise.all([session('mlp'),session('ae'),session('gan')])
  async function score(model,x,n){
    const input=new ort.Tensor('float32',x,[n,x.length/n])
    return (await model.run({input})).score.data
  }
  async function predict(inputs,n){
    const width=rows.features.length
    const [tree,network,encoder]=inputs.map(values=>Float32Array.from(values))
    if(tree.length!==width*n||network.length!==86*n||encoder.length!==83*n||
       !network.every(Number.isFinite)||!encoder.every(Number.isFinite))throw Error('Invalid batch')
    const probabilities=Array.from({length:n},(_,i)=>xgb(tree.subarray(i*width,(i+1)*width)).probability)
    const [mlpScores,aeScores,ganScores]=await Promise.all([score(mlp,network,n),score(ae,encoder,n),score(gan,tree,n)])
    if(mlpScores.length!==n||aeScores.length!==n||ganScores.length!==n)throw Error('Incomplete batch')
    return probabilities.map((p,i)=>[p,mlpScores[i],aeScores[i],ganScores[i]])
  }
  return {
    async flow(index){return {...rows.labels[index],scores:(await predict(rows.examples[index],1))[0]}},
    async family(index,label,n){
      const batch=await get('family-'+index+'.json')
      if(batch.label!==label||batch.n!==n)throw Error('Unexpected family')
      return predict(batch.inputs,n)
    }
  }
}
