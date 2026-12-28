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
  p.setDefaultTimeout(30000)
  p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,170))})
  const file=await p.evaluate(()=>{
   const c=document.createElement('canvas');c.width=900;c.height=350
   const g=c.getContext('2d');g.fillStyle='white';g.fillRect(0,0,900,350)
   g.fillStyle='black';g.font='bold 54px sans-serif';g.fillText('Penko Software',100,150);g.fillText('Buenos días',100,250)
   const pdf=new jspdf.jsPDF();pdf.addImage(c,'PNG',10,20,190,74)
   return [...new Uint8Array(pdf.output('arraybuffer'))]
  })
  const source={name:'scan.pdf',mimeType:'application/pdf',buffer:Buffer.from(file)}
  await p.locator('#source').setInputFiles(source)
  await p.locator('.ink').waitFor()
  await click('Tools');await click('Read a scan');await click('Recognize text')
  await p.getByLabel('Recognized text').waitFor()
  assert.match(await p.getByLabel('Recognized text').inputValue(),/Penko/i)
  await p.getByLabel('Text language').selectOption('spa')
  await click('Recognize text')
  await p.getByText('Check the text below.').waitFor()
  assert.match(await p.getByLabel('Recognized text').inputValue(),/Buenos/i)
  const field=p.getByLabel('Recognized text')
  const recognized=await field.inputValue()
  await field.fill(recognized+' extra')
  assert.ok(await p.getByRole('button',{name:'Download searchable PDF'}).isDisabled())
  await field.fill(recognized.replace(/Buenos/i,'Buenas'))
  const download=p.waitForEvent('download')
  await click('Download searchable PDF')
  const path='.checks/'+engine.name()+'-ocr.pdf'
  await (await download).saveAs(path)
  await p.locator('#source').setInputFiles(path)
  await p.locator('.textLayer span').filter({hasText:/Buenas/}).first().waitFor()
  await click('Tools');await click('Document inspector')
  await click('Check invisible text modes')
  await p.getByText('Invisible mode · pages 1').waitFor()
  await click('Review image export')
  assert.ok(await p.getByLabel('PDF output').isDisabled())
  await click('Cancel')
  await p.locator('#source').setInputFiles(source)
  await p.locator('.ink').waitFor()
  await click('Tools');await click('Compare PDFs')
  await p.getByLabel('Second PDF').setInputFiles(source)
  await p.getByText(/No visible changes/).waitFor()
  await click('Differences');await p.locator('.diff canvas').waitFor()
  const changed=await p.evaluate(()=>{const pdf=new jspdf.jsPDF();pdf.text('Different page',12,20);return [...new Uint8Array(pdf.output('arraybuffer'))]})
  await p.getByLabel('Second PDF').setInputFiles({...source,buffer:Buffer.from(changed)})
  await p.getByText(/Changed pixels in red/).waitFor()
  await click('Close')
  assert.deepEqual(errors,[])
  console.log(engine.name(),'OCR and compare passed')
 }finally{await browser.close()}
}
