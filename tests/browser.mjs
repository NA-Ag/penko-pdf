import {chromium,firefox} from '../../penko-writer/node_modules/playwright/index.mjs'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
for(const engine of [chromium,firefox]){
 const browser=await engine.launch()
 try{
  const p=await browser.newPage({offline:true,locale:'en-US',viewport:{width:1366,height:800}})
  const errors=[]
  p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
  p.setDefaultTimeout(4500)
  await p.goto(pathToFileURL('dist/Penko-PDF.html').href)
  const click=name=>p.getByRole('button',{name,exact:true}).first().click()
  const shot=name=>p.screenshot({path:'.checks/'+name+'-'+engine.name()+'.png'})
  await shot('start')
  await click('Try an example')
  await p.locator('.ink').waitFor({timeout:4500})
  await p.locator(".textLayer span").first().waitFor()
  await shot('read')
  await click('Search');await p.getByLabel('Find text').fill('krill')
  await p.locator('aside .pageBtn').click()
  assert.equal(await p.locator('.zoom input').inputValue(),'2')
  await click('Pen');const ink=p.locator('.ink');await ink.waitFor()
  const rect=await ink.boundingBox()
  await p.mouse.move(rect.x+40,rect.y+35);await p.mouse.down()
  await p.mouse.move(rect.x+130,rect.y+55,{steps:10});await p.mouse.up()
  await click('Text');await ink.click({position:{x:80,y:100}})
  await p.locator('textarea').fill('Test');await click('Apply')
  await click('Rotate')
  await click('Marks')
  await p.getByText('Test',{exact:true}).waitFor()
  await click('Undo');await click('Redo')
  await click('Pages');await click('Organize pages')
  await p.getByLabel('Keep pages in this order').fill('2,1')
  await click('Apply order')
  await click('Export')
  const d=p.waitForEvent('download')
  await click('Export PDF')
  const path='.checks/'+engine.name()+'.pdf'
  await (await d).saveAs(path)
  await p.locator('#source').setInputFiles(path)
  await p.locator('.ink').waitFor()
  assert.equal(await p.locator('.thumbs button').count(),2)
  await p.locator('.textLayer span').filter({hasText:'Life on the ice'}).waitFor()
  const r=await ink.boundingBox();assert.ok(r.width>r.height)
  assert.ok(await p.locator('.page canvas').first().evaluate(c=>{
   const ctx=c.getContext('2d'),a=ctx.getImageData(0,0,c.width,c.height).data
   let count=0
   for(let j=0;j<a.length;j+=4)if(a[j]>130&&a[j+1]<95&&a[j+2]<125)count++
   return count>250
  }))
  await p.locator('#source').setInputFiles({name:'broken.pdf',mimeType:'application/pdf',buffer:Buffer.from('broken')})
  await p.getByText('Could not complete').waitFor();await click('Cancel')
  assert.equal(await p.locator('.thumbs button').count(),2)
  await p.setViewportSize({width:390,height:780});await ink.waitFor()
  await shot('phone')
  assert.deepEqual(errors,[])
  console.log(engine.name(),'passed')
 }finally{await browser.close()}
}
