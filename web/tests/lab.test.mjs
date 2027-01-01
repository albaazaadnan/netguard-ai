import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {chromium} from 'playwright-core'
import {startLab} from '../lab.mjs'
test('public four-model inference on every recorded example',async t=>{
  const server=await startLab(0)
  t.after(()=>server.close())
  const browser=await chromium.launch({channel:'chrome'})
  t.after(()=>browser.close())
  const page=await browser.newPage({reducedMotion:'reduce'})
  page.setDefaultTimeout(10000)
  page.on('pageerror',e=>console.error(e.message))
  page.on('response',r=>{if(r.status()>=400) console.error(r.status(),r.url())})
  await page.goto(server.resolvedUrls.local[0]+'#arena')
  const select=page.getByLabel('Recorded flow')
  await select.waitFor()
  const n=await select.locator('option').count()
  assert.equal(await select.locator('option:checked').innerText(),'Flow 03 / '+n)
  assert.ok(n>=40)
  assert.equal(await page.locator('.decision,.truth').count(),0)
  assert.ok((await select.locator('option').allTextContents()).every(s=>/^Flow \d+ \/ \d+$/.test(s)))
  await page.route('**/models/gan.onnx',r=>r.abort(),{times:1})
  await page.getByRole('button',{name:'Run in browser'}).click()
  await page.getByRole('alert').waitFor()
  assert.equal(await page.locator('.decision,.truth').count(),0)
  await page.getByRole('button',{name:'Run in browser'}).click()
  await page.locator('.truth').waitFor()
  await select.selectOption('1')
  await page.getByRole('button',{name:'Run in browser'}).click()
  await page.locator('.truth').waitFor()
  assert.equal(await page.locator('.verdict').last().innerText(),'Attack')
  assert.match(await page.locator('.gan-note').innerText(),/Normal$/)
  for(let i=0;i<n;i++){
    await select.selectOption(String(i))
    assert.equal(await page.locator('.decision,.truth').count(),0)
    await page.getByRole('button',{name:'Run in browser'}).click()
    await page.getByText(/Computed in browser|Inference failed/).waitFor()
    assert.equal(await page.getByRole('alert').count(),0,'Mismatch for example '+(i+1))
    assert.equal(await page.locator('.decision').count(),4)
    for(const v of await page.locator('.decision dl div:first-child dd').allTextContents()){
      assert.ok(!v.startsWith('-'),'Negative score '+v)
    }
  }
  await page.emulateMedia({reducedMotion:'no-preference'})
  await page.getByRole('button',{name:'Run in browser'}).click()
  await page.locator('[data-phase=moving]').waitFor()
  assert.ok(await page.locator('.packet').first().evaluate(el=>el.getAnimations().length>0))
  assert.equal(await page.locator('.decision,.truth').count(),0)
  await page.locator('.truth').waitFor()
  await page.setViewportSize({width:320,height:850})
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  for(const name of ['Next flow','Random flow','Previous flow']){
    const before=await select.inputValue()
    await page.getByRole('button',{name}).click()
    assert.notEqual(await select.inputValue(),before)
    assert.equal(await page.locator('.decision,.truth').count(),0)
  }
  await page.getByText('Explore held-out families').click()
  await page.getByLabel('Held-out family').waitFor()
  assert.equal(await page.locator('.decision,.truth').count(),0)
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
})

test('zero-day runs verify all six families and hide partial or stale results',async t=>{
  const server=await startLab(0)
  t.after(()=>server.close())
  const browser=await chromium.launch({channel:'chrome'})
  t.after(()=>browser.close())
  const page=await browser.newPage()
  page.setDefaultTimeout(10000)
  const requests=[]
  page.on('request',request=>{if(request.url().includes('/models/'))requests.push(request.url())})
  await page.goto(server.resolvedUrls.local[0]+'#zero-day')
  const select=page.getByLabel('Held-out family')
  const run=page.getByRole('button',{name:'Run in browser'})
  const hidden=async()=>assert.equal(await page.locator('.decision,.truth,.recall-bar').count(),0)
  await select.selectOption('Heartbleed')
  await hidden()
  assert.equal(requests.length,0)
  // A malformed model input must prevent any results from being shown.
  await page.route('**/models/family-1.json',async route=>{
    const batch=JSON.parse(readFileSync(new URL('../dist/models/family-1.json',import.meta.url),'utf8'))
    batch.inputs[1].pop(); batch.n=11
    await route.fulfill({json:batch})
  },{times:1})
  await run.click()
  await page.locator('[data-phase=moving]').waitFor()
  assert.ok(await select.isDisabled())
  await hidden()
  await page.getByRole('alert').waitFor()
  await hidden()
  await page.emulateMedia({reducedMotion:'reduce'})
  const cases=[
    ['Heartbleed',11,11,1,0],['Botnet',736,45,44,23],['Infiltration',36,35,23,15],
    ['Web Attack - Brute Force',73,73,73,3],['Web Attack - SQL Injection',13,1,1,1],['Web Attack - XSS',18,18,1,0]
  ]
  for(const [label,n,ae,gan,baseline] of cases){
    await select.selectOption(label)
    await hidden()
    await run.click()
    await page.locator('.truth,[role=alert]').first().waitFor()
    assert.equal(await page.getByRole('alert').count(),0,label)
    assert.equal(await page.locator('.gan-note').innerText(),`Optimized · Baseline detected ${baseline} of ${n}`)
    assert.deepEqual(await page.locator('.verdict').allTextContents(),[0,0,ae,gan].map(h=>h+' of '+n+' detected'))
    assert.deepEqual(await page.locator('.decision dd').allTextContents(),
      [0,0,ae,gan].flatMap(h=>[String(n-h),Number((100*h/n).toFixed(2))+'%']))
  }
  assert.equal(requests.filter(u=>u.includes('family-')).length,7)
  for(const file of ['trees.json','mlp.onnx','ae.onnx','gan.onnx','ort-wasm-simd-threaded.wasm'])assert.ok(requests.some(u=>u.endsWith(file)),file)
  await page.getByText('Try a single flow').click()
  await page.getByLabel('Recorded flow').waitFor()
  await hidden()
})
