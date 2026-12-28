import {chromium,firefox} from '../../penko-writer/node_modules/playwright/index.mjs'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
for(const engine of [chromium,firefox]){
 const browser=await engine.launch()
 try{
  const p=await browser.newPage({offline:true,locale:'es-MX',viewport:{width:375,height:730}})
  p.setDefaultTimeout(4000)
  await p.goto(pathToFileURL('dist/Penko-PDF.html').href)
  const click=name=>p.getByRole('button',{name,exact:true}).first().click()
  const check=async()=>assert.ok(await p.locator('#box').evaluate(d=>d.scrollWidth<=d.clientWidth+1))
  await click('Probar un ejemplo')
  await click('Herramientas');await check()
  await click('Penko Office');await check()
  await click('Writer · Texto editable')
  await click('Revisar texto')
  await p.getByLabel('Texto de la página').waitFor()
  await check()
  assert.match(await p.getByLabel('Texto de la página').inputValue(),/Hielo bajo la lupa/)
  console.log(engine.name(),'mobile passed')
 }finally{await browser.close()}
}
