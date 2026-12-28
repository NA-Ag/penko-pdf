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
  const doc=await p.evaluate(()=>{
   const pdf=new window.jspdf.jsPDF({encryption:{userPassword:'test-reader',ownerPassword:'test-owner'}})
   pdf.text('Offline PDF',20,30)
   return [...new Uint8Array(pdf.output('arraybuffer'))]
  })
  const protectedFile={name:'sealed.pdf',mimeType:'application/pdf',buffer:Buffer.from(doc)}
  await p.locator('#source').setInputFiles(protectedFile)
  const pw=p.getByLabel('PDF password')
  await pw.fill('wrong');await click('Unlock')
  await p.getByText('Try another password').waitFor()
  await pw.fill('test-reader');await click('Unlock')
  await p.locator('.textLayer span').filter({hasText:'Offline PDF'}).waitFor()
  await click('Export');await click('Export PDF');await p.getByText('Cannot preserve these pages').waitFor();await click('Review image export');assert.equal(await p.getByLabel('PDF output').inputValue(),'pdf');await click('Cancel')
  const open=p.waitForEvent('filechooser')
  await click('Add PDFs')
  await (await open).setFiles(protectedFile)
  await pw.fill('test-reader');await click('Unlock')
  await p.locator('.thumbs button').nth(1).waitFor()
  await click('Organize pages');await click('Duplicate page')
  assert.equal(await p.locator('.thumbs button').count(),3)
  await click('Organize pages');await click('Remove page')
  assert.equal(await p.locator('.thumbs button').count(),2)
  await click('Undo')
  assert.equal(await p.locator('.thumbs button').count(),3)
  await click('Settings');await click('Español')
  await p.setViewportSize({width:360,height:740})
  await p.locator('.ink').waitFor()
  await click('Páginas');await click('Organizar páginas');await click('Cancelar')
  assert.ok(await p.evaluate(()=>document.body.scrollWidth<=innerWidth))
  assert.deepEqual(errors,[])
  console.log(engine.name(),'import passed')
 }finally{await browser.close()}
}
