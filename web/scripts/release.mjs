// Export only the four inference models, runtime and prepared evaluation inputs.
import {existsSync,readFileSync,readdirSync,writeFileSync,statSync,mkdirSync,copyFileSync} from 'node:fs'
import {resolve,relative,sep} from 'node:path'

const dist=resolve('dist')
const out=resolve(dist,'models')
mkdirSync(out,{recursive:true})
const json=path=>JSON.parse(readFileSync(path,'utf8'))
const packaged=existsSync('../models/browser/arena.json')
const priv=packaged?'../models/browser/':'../validation/private/'
const runtime=packaged?priv:'../validation/node_modules/onnxruntime-web/dist/'
const summary=json('src/study-results.json')
const arena=json(priv+'arena.json')
const {features,examples,signature=arena.labels}=arena
if(examples.length!==json('src/flows.json').length||signature.length!==examples.length||features.length!==86)throw Error('Invalid Arena inputs')
const labels=signature.map(({label,held})=>({label,held}))
writeFileSync(resolve(out,'arena.json'),JSON.stringify({features,examples,labels}))
const modelFiles=['arena.json','trees.json','mlp.onnx','ae.onnx','gan.onnx']
copyFileSync(packaged?priv+'trees.json':'../../models/xgboost_global_binary.json',resolve(out,'trees.json'))
for(const file of ['mlp.onnx','ae.onnx','gan.onnx'])copyFileSync(priv+file,resolve(out,file))
for(const file of ['ort.wasm.min.mjs','ort-wasm-simd-threaded.mjs','ort-wasm-simd-threaded.wasm']){
  copyFileSync(runtime+file,resolve(out,file))
  modelFiles.push(file)
}
summary.held.forEach(({label,n},i)=>{
  const file='family-'+i+'.json'
  const batch=json(priv+file)
  if(batch.label!==label||[86,86,83].some((width,j)=>batch.inputs[j].length!==width*n))throw Error('Invalid '+file)
  writeFileSync(resolve(out,file),JSON.stringify({label,n,inputs:batch.inputs}))
  modelFiles.push(file)
})
writeFileSync(resolve(dist,'.nojekyll'),'')
const packages=['react','react-dom','scheduler','lucide-react',
  '@fontsource-variable/inter','@fontsource-variable/manrope','@fontsource-variable/source-code-pro']
const notices=packages.map(name=>name+'\n\n'+readFileSync(resolve('node_modules',name,'LICENSE'),'utf8'))
const mit=readFileSync(resolve('node_modules/react/LICENSE'),'utf8')
notices.unshift('NetGuard AI · Original application code only\n\n'+readFileSync(resolve('../LICENSE'),'utf8'))
notices.push('ONNX Runtime Web\n'+mit.replace(/^Copyright.*$/m,'Copyright (c) Microsoft Corporation. All rights reserved.'))
notices.push('Map data · Natural Earth 1:50m land polygons · https://www.naturalearthdata.com/')
writeFileSync(resolve(dist,'notices.txt'),notices.join('\n\n'))

const required=new Set(['index.html','mark.svg','notices.txt','team/adnan-al-baaza.webp','team/ayoub-el-moujahid.webp','project-report-draft.pdf'])
required.add('.nojekyll')
for(const file of modelFiles)required.add('models/'+file)
const bundles=/^assets\/[\w-]+\.(js|css|woff2)$/
let bytes=0
for(const entry of readdirSync(dist,{recursive:true,withFileTypes:true})){
  if(entry.isDirectory())continue
  const file=resolve(entry.parentPath,entry.name)
  const name=relative(dist,file).split(sep).join('/')
  if(!entry.isFile()||(!required.delete(name)&&!bundles.test(name)))throw Error('Unexpected release file '+name)
  if(/\.(js|css|html)$/.test(name)){
    const contents=readFileSync(file,'utf8')
    if(/validation[\\/]+private|[A-Z]:[\\/]+Users[\\/]|Watch Demo|Live Simulator|geist-mono/i.test(contents)){
      throw Error('Private path or obsolete UI found in '+name)
    }
    if(name==='index.html'&&contents.includes('data-local-lab'))throw Error('Live mode enabled in static HTML')
  }
  bytes+=statSync(file).size
}
if(required.size)throw Error('Missing release files '+[...required].join(', '))
console.log('Static release checked · '+bytes+' bytes')
