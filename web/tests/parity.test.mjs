import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {chromium} from 'playwright-core'
import {startLab} from '../lab.mjs'

const json=file=>JSON.parse(readFileSync(new URL(file,import.meta.url)))
test('public model inputs match Python on all 948 browser evaluations',async t=>{
  const server=await startLab(0)
  t.after(()=>server.close())
  const browser=await chromium.launch({channel:'chrome'})
  t.after(()=>browser.close())
  const p=await browser.newPage()
  for(const name of ['live.mjs','xgboost.mjs']){
    await p.route('**/check/'+name,r=>r.fulfill({contentType:'application/javascript',
      body:readFileSync(new URL('../src/inference/'+name,import.meta.url))}))
  }
  await p.goto(server.resolvedUrls.local[0]+'#arena')
  const {held,aeThreshold,ganThreshold}=json('../src/study-results.json')
  const reference=existsSync(new URL('../../validation/private/arena.json',import.meta.url))
    ? [...json('../../validation/private/arena.json').signature.map(r=>r.scores),
       ...held.flatMap((_,i)=>json('../../validation/private/family-'+i+'.json').scores)]
    : json('./fixtures/python-scores.json')
  const outputs=await p.evaluate(async families=>{
    const {loadLab}=await import('./check/live.mjs')
    const lab=await loadLab()
    const out=[]
    for(let i=0;i<61;i++)out.push((await lab.flow(i)).scores)
    for(const [i,{label,n}] of families.entries())out.push(...await lab.family(i,label,n))
    return out
  },held)
  assert.equal(outputs.length,948)
  assert.equal(reference.length,outputs.length)
  outputs.forEach((row,i)=>{
    assert.equal(row.length,4)
    row.forEach((score,j)=>{
      const expected=reference[i][j]
      const threshold=j===2?aeThreshold:j===3?ganThreshold:0.5
      const flag=x=>j===1?x>=threshold:x>threshold
      assert.equal(flag(score),flag(expected))
      assert.ok(Math.abs(score-expected)<=(j===2?1e-5*Math.max(1,Math.abs(expected)):1e-6))
    })
  })
})
