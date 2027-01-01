import test from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

test('all public pages, keyboard controls and live inference at a repository subpath', async t => {
  const server = await preview({base:'/netguard/',preview:{host:'127.0.0.1',port:0}})
  t.after(()=>server.close())
  const browser = await chromium.launch({channel:'chrome'})
  t.after(()=>browser.close())
  const errors = []
  for (const width of [1440,1024,768,390,320]) {
    const page = await browser.newPage({viewport:{width,height:900},reducedMotion:width===1440?'no-preference':'reduce'})
    page.setDefaultTimeout(18000)
    page.on('request',r=>{
      const url=new URL(r.url())
      if(url.origin!==new URL(server.resolvedUrls.local[0]).origin||url.pathname.includes('/_local/'))errors.push(url.href)
    })
    page.on('pageerror',e=>errors.push(e.message))
    page.on('response',r=>{if(r.status()>=400) errors.push(r.url())})
    const click = name => page.getByRole('button',{name,exact:true}).click()
    const fits = async()=> assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),String(width)+page.url())
    await page.goto(server.resolvedUrls.local[0])
    await page.getByText('Explore the study').waitFor()
    await page.evaluate(()=>document.fonts.ready)
    assert.equal(await page.evaluate(()=>new Set([...document.fonts].filter(f=>f.status==='loaded').map(f=>f.family)).size),3)
    await fits()
    if(process.env.SCREENSHOTS){
      await page.waitForTimeout(1050)
      await page.screenshot({path:width+'.jpg.local',type:'jpeg',quality:90,fullPage:true})
    }
    if(width===1440) await click('Pause network animation')
    else await page.getByRole('button',{name:'Play network animation'}).waitFor()
    await click('Explore the study')
    await page.locator('#Dataset:focus').waitFor()
    if(width<=800){
      await click('Study menu')
      await page.locator('.mast nav button:focus').waitFor()
      await page.keyboard.press('Escape')
      await page.locator('.toggle:focus[aria-expanded=false]').waitFor()
      await click('Study menu')
    }
    await click('Results')
    await page.locator('#Results:focus').waitFor()
    await page.getByLabel('Attacks detected').selectOption({label:'Heartbleed'})
    await page.getByText('11 / 11').waitFor()
    await fits()
    await page.getByRole('link',{name:'Launch App'}).last().click()
    await page.getByLabel('Recorded flow').waitFor()
    await page.getByRole('button',{name:'Run in browser'}).waitFor()
    assert.equal(await page.locator('.decision,.truth').count(),0)
    await click('Run in browser')
    await page.locator('.truth').waitFor()
    await fits()
    await click('Next flow')
    assert.equal(await page.locator('.decision,.truth').count(),0)
    await page.getByText('Explore held-out families').click()
    const family=page.getByLabel('Held-out family')
    await family.selectOption('Web Attack - SQL Injection')
    await fits()
    assert.equal(await page.locator('.decision,.truth').count(),0)
    await click('Run in browser')
    await page.getByRole('region',{name:'GAN'}).getByText('1 of 13 detected').waitFor()
    await fits()
    await family.selectOption('Infiltration')
    assert.equal(await page.locator('.decision,.truth').count(),0)
    if(width<=800){
      await click('Application menu')
      await page.keyboard.press('Escape')
      await page.locator('.toggle:focus[aria-expanded=false]').waitFor()
      await click('Application menu')
    }
    await page.getByRole('link',{name:'About',exact:true}).click()
    await page.getByRole('heading',{name:'About NetGuard AI'}).waitFor()
    assert.deepEqual(await page.locator('.team li h3').allTextContents(),
      ['Adnan Al Baaza','Hazem Douzi','Ayoub El-Moujahid','Mohamed Errahmouni'])
    assert.equal(await page.locator('.portrait-placeholder').count(),2)
    await page.getByRole('img',{name:'Ayoub El-Moujahid'}).evaluate(img=>img.decode())
    assert.equal(await page.getByRole('link',{name:'NetGuard AI on GitHub'}).count(),2)
    const portrait=page.getByRole('img',{name:'Adnan Al Baaza'})
    await portrait.evaluate(img=>img.decode())
    assert.ok(await portrait.evaluate(img=>{
      const box=img.parentElement.getBoundingClientRect()
      const photo=img.getBoundingClientRect()
      return photo.left<=box.left&&photo.top<=box.top&&photo.right>=box.right&&photo.bottom>=box.bottom
    }))
    await fits()
    if(width===1440){
      const href=await page.getByRole('link',{name:'Project report (PDF) · Draft'}).evaluate(a=>a.href)
      const pdf=await page.request.get(href)
      assert.equal((await pdf.body()).subarray(0,5).toString(),'%PDF-')
    }
    await page.getByRole('link',{name:'Explore the research'}).click()
    await page.getByRole('heading',{name:'Research Explorer'}).waitFor()
    await page.reload()
    await page.getByRole('heading',{name:'Research Explorer'}).waitFor()
    await page.getByRole('button',{name:/Friday/}).click()
    await page.locator('.daily-summary').getByText('178,617').waitFor()
    await fits()
    await page.getByRole('link',{name:'Back to study'}).click()
    await page.getByText('Explore the study').waitFor()
    for(const old of ['overview','simulator','demo','explain']){
      await page.goto(server.resolvedUrls.local[0]+'#'+old)
      await page.getByText('Explore the study').waitFor()
      assert.equal(await page.locator('aside,.shell,.panel').count(),0)
    }
    await fits()
    await page.close()
  }
  assert.deepEqual(errors,[])
})
