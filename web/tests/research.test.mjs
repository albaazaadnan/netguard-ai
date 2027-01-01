import test from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {preview} from 'vite'
import {readFileSync} from 'node:fs'

const figures=JSON.parse(readFileSync(new URL('../src/research/figures.json',import.meta.url)))
const results=JSON.parse(readFileSync(new URL('../src/study-results.json',import.meta.url)))

test('research charts reconcile with the test sets and decisions',()=>{
  const {days,parts,curves,multi,invalid,conflict}=figures
  const sum=values=>values.reduce((a,b)=>a+b,0)
  assert.equal(sum(days.map(day=>day.total)),2099976)
  for(const d of days)assert.equal(d.total,d.benign+d.attacks+d.removed)
  assert.equal(sum(days.map(day=>day.removed)),invalid+conflict)
  for(const p of Object.values(parts))assert.equal(sum(Object.values(p.labels)),p.count)
  assert.equal(sum(Object.values(parts).map(p=>p.count)),2099976-invalid-conflict)
  for(const {label,n} of results.held)assert.equal(n,parts.zeroday.labels[label])
  for(const [model,{points,auc}] of curves.entries()){
    assert.equal(sum(Object.values(results.original[model])),parts.test.count)
    assert.deepEqual(points[0],[0,0])
    assert.deepEqual(points.at(-1),[1,1])
    let area=0
    for(let i=1;i<points.length;i++){
      const [x,y]=points[i], [prevX,prevY]=points[i-1]
      assert.ok(x>=prevX&&y>=prevY)
      area+=(x-prevX)*(y+prevY)/2
    }
    assert.ok(Math.abs(area-auc)<.001)
  }
  const mlp=JSON.parse(readFileSync(new URL('../src/research/mlp.json',import.meta.url)))
  assert.deepEqual(mlp.labels,multi.labels)
  for(const result of [multi,mlp]){
    const {matrix,labels}=result
    for(const [i,label] of labels.entries())assert.equal(sum(matrix[i]),parts.test.labels[label])
    const correct=sum(matrix.map((r,i)=>r[i]))
    const macro=sum(matrix.map((r,i)=>2*r[i]/(sum(r)+sum(matrix.map(row=>row[i])))))/labels.length
    assert.equal(result.accuracy,correct/parts.test.count)
    assert.ok(Math.abs(result.macroF1-macro)<1e-12)
  }
})

test('research deep links, chapters and detector controls work without private files',async t=>{
  const server=await preview({base:'/netguard/',preview:{host:'127.0.0.1',port:0}})
  t.after(()=>server.close())
  const browser=await chromium.launch({channel:'chrome'})
  t.after(()=>browser.close())
  const page=await browser.newPage({reducedMotion:'reduce'})
  page.setDefaultTimeout(6000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>{if(r.url().includes('/_local/'))errors.push(r.url())})
  for(const width of [1440,320]){
    await page.setViewportSize({width,height:900})
    const fits=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),page.url())
    await page.goto(server.resolvedUrls.local[0]+'#research/preprocessing')
    await page.getByText('Class balance by partition').click()
    await page.getByRole('table').getByText('1,140,495').waitFor()
    await fits()
    await page.getByRole('combobox',{name:'Partition'}).selectOption('3')
    await page.getByRole('table').getByText('Heartbleed').waitFor()
    await page.locator('.turn-page').getByText('Model design').click()
    await page.getByRole('button',{name:'MLP'}).click()
    await page.getByText('A supervised neural network').waitFor()
    await page.getByRole('button',{name:'GAN'}).click()
    await page.getByText('Adversarial training').waitFor()
    await fits()
    if(width===320)await page.getByRole('combobox',{name:'Research chapter'}).selectOption('3')
    else await page.locator('.contents').getByText('Binary results').click()
    await page.getByText('ROC curve and decision threshold').click()
    for(const [i,name] of ['XGBoost','MLP','Autoencoder','GAN'].entries()){
      await page.getByRole('button',{name}).click()
      await page.getByText('ROC AUC '+figures.curves[i].auc.toFixed(8)).waitFor()
      assert.equal(await page.locator('.matrix td span').count(),4)
      await fits()
    }
    await page.locator('.matrix').getByText('49,847').waitFor()
    await page.getByRole('button',{name:'Baseline'}).click()
    await page.locator('.matrix').getByText('27,624').waitFor()
    await page.getByRole('button',{name:'Optimized'}).click()
    await page.locator('.matrix').getByText('11,327').waitFor()
    await page.locator('.turn-page').getByText('Multiclass results').click()
    await page.getByRole('combobox',{name:'Actual class'}).selectOption('7')
    assert.equal(await page.locator('.mistakes strong').innerText(),'5')
    await fits()
    await page.getByRole('button',{name:'MLP',exact:true}).click()
    await page.getByText('MLP · 272 classification errors').waitFor()
    assert.equal(await page.locator('.mistakes strong').innerText(),'8')
    await page.getByRole('combobox',{name:'Actual class'}).selectOption('8')
    assert.deepEqual(await page.locator('.mistakes strong').allTextContents(),['5','249'])
    await page.getByText('Where these scores come from').click()
    await fits()
    await page.locator('.turn-page').getByText('Held-out attacks').click()
    await page.getByRole('button',{name:'Autoencoder'}).click()
    await page.getByText('Autoencoder · 183 of 887 detected').waitFor()
    await page.getByRole('button',{name:'GAN'}).click()
    await page.getByText('GAN · 143 of 887 detected').waitFor()
    await page.getByRole('button',{name:'Baseline'}).click()
    await page.getByText('GAN · 42 of 887 detected').waitFor()
    await fits()
    await page.locator('.turn-page').getByText('Limitations').click()
    await page.getByText('What browser parity covers').click()
    await page.reload()
    await page.getByText('What the evidence supports').waitFor()
    await page.goBack()
    await page.getByText('XGBoost · 0 of 887 detected').waitFor()
    await page.getByText('Explore a family in Zero-Day Lab').click()
    await page.getByLabel('Held-out family').waitFor()
    assert.equal(await page.locator('.decision,.truth').count(),0)
  }
  assert.deepEqual(errors,[])
})
