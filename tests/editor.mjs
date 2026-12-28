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
  const canvas=p.locator('.ink')
  const tool=async name=>{await click('Tools');await click(name)}
  const drag=async(n,x,y,w,h)=>{
   await n.waitFor()
   const b=await n.boundingBox()
   await p.mouse.move(b.x+b.width*x,b.y+b.height*y);await p.mouse.down()
   await p.mouse.move(b.x+b.width*(x+w),b.y+b.height*(y+h),{steps:8});await p.mouse.up()
  }
  const get=async(label,file)=>{
   const download=p.waitForEvent('download')
   await click(label)
   const path='.checks/'+engine.name()+'-'+file+'.pdf'
   await (await download).saveAs(path)
   return path
  }
  const replace=async path=>{
   await p.locator('#source').setInputFiles(path)
   await p.locator('.docHead strong').filter({hasText:path.split('/').pop().slice(0,-4)}).waitFor()
   await canvas.waitFor()
  }
  await click('Try an example')
  await canvas.waitFor()
  await tool('Create form field')
  await p.getByLabel('Field name').fill('Observer')
  await click('Draw field')
  await drag(canvas,.12,.76,.4,.05)
  await tool('Create form field')
  await p.getByLabel('Field name').fill('Approved')
  await p.getByLabel('Field type').selectOption('check')
  await click('Draw field')
  await drag(canvas,.65,.76,.04,.03)
  await click('Export')
  const forms=await get('Export PDF','form')
  await replace(forms)
  await tool('Fill form')
  await p.getByLabel('Observer').fill('María')
  await p.getByLabel('Approved').check()
  const saved=await get('Download filled PDF','filled')
  await p.locator('#source').setInputFiles(saved)
  await p.locator('.docHead strong').filter({hasText:'filled'}).waitFor()
  await tool('Fill form')
  assert.equal(await p.getByLabel('Observer').inputValue(),'María')
  assert.ok(await p.getByLabel('Approved').isChecked())
  await click('Cancel')
  await tool('Draw signature')
  await drag(p.locator('.pad'),.1,.3,.7,.4);await click('Place signature')
  await canvas.click({position:{x:40,y:190}})
  await tool('Stamp');await click('APPROVED');await click('Place stamp')
  await canvas.click({position:{x:45,y:260}})
  await click('Marks')
  await p.getByText('Signature',{exact:true}).waitFor()
  await p.locator('aside').getByText('APPROVED',{exact:true}).waitFor()
  await tool('Redact areas');await click('Mark areas')
  await drag(canvas,.03,.1,.85,.1)
  await click('Read');await canvas.waitFor()
  assert.equal(await p.locator('.page .textLayer').count(),0)
  await click('Details')
  await p.getByText('Text hidden on a page marked for redaction.').waitFor()
  await click('Search')
  await p.getByLabel('Find text').fill('Ice under the lens')
  await p.getByText(/No matches/).waitFor()
  await click('Export')
  assert.ok(await p.getByLabel('PDF output').isDisabled())
  assert.equal(await p.getByLabel('PDF output').inputValue(),'pdf')
  await click('Current')
  await replace(await get('Export PDF','masked'))
  assert.equal(await p.locator('.textLayer span').count(),0)
  assert.ok(await p.locator('.page canvas').first().evaluate(c=>{
   const px=c.getContext('2d').getImageData(c.width*.2,c.height*.15,1,1).data
   return px[0]<10&&px[1]<10&&px[2]<10
  }))
  await tool('Fill form')
  await p.getByText('No supported editable fields.').waitFor()
  assert.deepEqual(errors,[])
  console.log(engine.name(),'editor passed')
 }finally{await browser.close()}
}
