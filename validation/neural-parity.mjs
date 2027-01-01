// No network requests leave Chrome. The route exposes only selected in-memory buffers.
import {createRequire} from 'node:module'
const {chromium}=createRequire(new URL('../web/package.json',import.meta.url))('playwright-core')
import {existsSync,readFileSync,writeFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {fileURLToPath} from 'node:url'
const file=name=>new URL('private/'+name,import.meta.url)
const source=process.argv.includes('--gan')?'gan':'neural'
const runtime=existsSync(new URL('../models/browser/',import.meta.url))?'../models/browser/':'node_modules/onnxruntime-web/dist/'
const report=JSON.parse(readFileSync(file(source+'.json')))
const browser=await chromium.launch({channel:'chrome'})
report.chrome=browser.version()
try {
  const page=await browser.newPage()
  const base='https://validation.invalid/'
  const assets=['ort.wasm.min.mjs','ort-wasm-simd-threaded.mjs','ort-wasm-simd-threaded.wasm']
  let batch
  await page.route('**/*',route=>{
    const url=route.request().url()
    if(url===base)return route.fulfill({contentType:'text/html',body:'<!doctype html>'})
    if(url===base+'batch')return route.fulfill({body:batch,contentType:'application/octet-stream'})
    const asset=assets.find(s=>base+s===url)
    if(!asset)return route.abort()
    return route.fulfill({path:fileURLToPath(new URL(runtime+asset,import.meta.url)),
      contentType:asset.endsWith('wasm')?'application/wasm':'text/javascript'})
  })
  await page.goto(base)
  for(const name of Object.keys(report.thresholds)){
    batch=readFileSync(file(name+'.onnx'))
    await page.evaluate(async()=>{
      const ort=window.ortRuntime=await import('/ort.wasm.min.mjs')
      ort.env.wasm.numThreads=1
      window.net=await ort.InferenceSession.create(new Uint8Array(await (await fetch('/batch')).arrayBuffer()),
        {executionProviders:['wasm']})
    })
    const width=name==='ae'?83:86
    const threshold=report.thresholds[name]
    const decide=x=>name==='mlp'?x>=threshold:x>threshold
    for(const [split,models] of Object.entries(report.splits)){
      const info=models[name]
      const inputs=readFileSync(file(split+'.'+name+'.bin'))
      const reference=readFileSync(file(split+'.'+name+'.scores'))
      const stats={count:0,max_abs:0,max_scaled:0,changed:0}
      assert.equal(inputs.length,info.count*width*4)
      assert.equal(reference.length,info.count*4)
      for(let start=0;start<info.count;start+=4096){
        batch=inputs.subarray(start*width*4,(start+4096)*width*4)
        const scores=await page.evaluate(async width=>{
          const data=new Float32Array(await (await fetch('/batch')).arrayBuffer())
          const input=new window.ortRuntime.Tensor('float32',data,[data.length/width,width])
          return Array.from((await window.net.run({input})).score.data)
        },width)
        assert.equal(scores.length,batch.length/(width*4))
        scores.forEach((score,i)=>{
          const expected=reference.readFloatLE((start+i)*4)
          assert.ok(Number.isFinite(score))
          const err=Math.abs(score-expected)
          stats.count++
          stats.max_abs=Math.max(stats.max_abs,err)
          stats.max_scaled=Math.max(stats.max_scaled,err/Math.max(1,Math.abs(expected)))
          if(decide(score)!==decide(expected))stats.changed++
        })
      }
      console.log(name,split,stats)
      info.browser=stats
      assert.equal(stats.count,info.count)
      assert.equal(stats.changed,0)
      assert.ok(stats.max_scaled<=(name==='ae'?1e-5:1e-6))
    }
    await page.evaluate(()=>window.net.release())
  }
  writeFileSync(new URL(source+'-evidence.json',import.meta.url),JSON.stringify(report,null,2)+'\n')
} finally {await browser.close()}
