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
  await click('Try an example')
  await p.locator('.ink').waitFor()
  async function replace(){
   await click('Tools');await click('Edit existing text')
   await p.locator('select').filter({hasText:'Ice under the lens'}).selectOption(await p.locator('option').filter({hasText:'Ice under the lens'}).getAttribute('value'))
   await p.getByLabel('Replacement').fill('Hielo y café')
   await click('Apply')
   await p.locator('.textLayer span').filter({hasText:'Hielo y café'}).waitFor()
  }
  await replace()
  await click('Undo')
  await p.locator('.textLayer span').filter({hasText:'Ice under the lens'}).waitFor()
  await click('Redo')
  await p.locator('.textLayer span').filter({hasText:'Hielo y café'}).waitFor()
  await click('Tools');await click('Insert picture')
  const png=await p.evaluate(()=>{
   const c=document.createElement('canvas');c.width=100;c.height=50
   const ctx=c.getContext('2d');ctx.fillStyle='#ff00ff';ctx.fillRect(0,0,100,50)
   return c.toDataURL().split(',')[1]
  })
  await p.locator('#form input[type=file]').setInputFiles({name:'image.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')})
  await p.locator('.hint').waitFor()
  await p.locator('.ink').click({position:{x:50,y:95}})
  await click('Text')
  await p.locator('.ink').click({position:{x:55,y:200}})
  await p.locator('textarea').fill('Original label');await click('Apply')
  await click('Marks');await click('Original label')
  await p.locator('textarea').fill('Revised label');await click('Apply')
  await click('Image')
  await p.getByLabel('Left %').fill('10');await p.getByLabel('Top %').fill('20')
  await click('Apply')
  await click('Rotate')
  await click('Export');await click('Current')
  const d=p.waitForEvent('download')
  await click('Export PDF')
  const path='.checks/'+engine.name()+'-native.pdf'
  await (await d).saveAs(path)
  await p.locator('#source').setInputFiles(path)
  await p.locator('.textLayer span').filter({hasText:'Revised label'}).waitFor()
  await p.locator('.textLayer span').filter({hasText:'Hielo y café'}).waitFor()
  assert.equal(await p.locator('.textLayer span').filter({hasText:'Ice under the lens'}).count(),0)
  assert.ok(await p.locator('.page canvas').first().evaluate(c=>{
   const [r,g,b]=c.getContext('2d').getImageData(.76*c.width,.18*c.height,1,1).data
   return r>240&&g<10&&b>240
  }))
  assert.deepEqual(errors,[])
  console.log(engine.name(),'objects passed')
 }finally{await browser.close()}
}
