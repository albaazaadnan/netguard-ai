import test from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {startLab} from '../lab.mjs'

test('re-entering sections, keyboard selection, reduced motion and portrait hover', async t=>{
  const server=await startLab(0)
  t.after(()=>server.close())
  const browser=await chromium.launch({channel:'chrome'})
  t.after(()=>browser.close())
  const page=await browser.newPage({viewport:{width:1160,height:620},reducedMotion:'no-preference'})
  page.setDefaultTimeout(6000)
  await page.goto(server.resolvedUrls.local[0])
  await page.locator('.hero.visible').waitFor()
  await page.evaluate(()=>document.fonts.ready)
  const visit=async selector=>{
    await page.locator(selector).first().evaluate(el=>el.scrollIntoView({block:'center'}))
    await page.locator(selector+'.visible').first().waitFor()
  }
  for(const section of ['.daily','.split','.diagrams>div','.family','.try']){
    for(let pass=0;pass<2;pass++){
      await visit('.hero')
      await page.locator(section+'.visible').first().waitFor({state:'detached'})
      // Capture the start even if a short animation finishes before the next browser poll.
      await page.locator(section).first().evaluate(el=>{
        delete el.dataset.started
        el.addEventListener('animationstart',()=>{el.dataset.started='yes'},{once:true})
      })
      await visit(section)
      await page.locator(section+'[data-started=yes]').first().waitFor()
    }
  }
  const layer=page.locator('.packet-layers>g').first()
  await page.waitForFunction(()=>!document.querySelector('.packet-layers').getAnimations().length)
  const start=await layer.evaluate(el=>getComputedStyle(el).transform)
  await page.waitForFunction(t=>getComputedStyle(document.querySelector('.packet-layers>g')).transform!==t,start)
  await visit('.hero')
  await page.waitForFunction(()=>document.querySelector('.packet-layers>g').getAnimations()[0]?.playState==='paused')
  const select=page.locator('#family')
  await select.evaluate(el=>el.scrollIntoView({block:'center'}))
  await select.click()
  if(await page.evaluate(()=>CSS.supports('appearance','base-select'))){
    assert.equal(await select.evaluate(el=>getComputedStyle(el,'::picker(select)').borderRadius),'13px')
    assert.equal(await select.locator('option:checked').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(186, 242, 214)')
  }
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  assert.equal(await select.inputValue(),'0')
  await page.goto(server.resolvedUrls.local[0]+'#about')
  await page.getByText('MLP · Global Preprocessing',{exact:true}).waitFor()
  const portrait=page.locator('.portrait').first()
  await portrait.hover()
  await page.waitForFunction(()=>getComputedStyle(document.querySelector('.portrait')).transform!=='none')
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.waitForFunction(()=>getComputedStyle(document.querySelector('.portrait')).transform==='none')
  await page.getByText('Back to study').click()
  await visit('.try')
  assert.equal(await page.locator('.try').evaluate(el=>el.getAnimations({subtree:true}).length),0)
})
