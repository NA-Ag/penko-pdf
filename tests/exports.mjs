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
  const doc=await p.evaluate(async()=>{
   const {PDFDocument,PDFName,PDFString}=PDFLib
   const pdf=await PDFDocument.create()
   for(const word of ['First','Second','Third','Excluded']){
    const pg=pdf.addPage([300,480])
    pg.drawText(word,{x:20,y:300})
   }
   const ctx=pdf.context,root=ctx.obj({Type:'Outlines',Count:2}),ref=ctx.register(root)
   const entry=(n,title)=>ctx.obj({Title:PDFString.of(title),Parent:ref,Dest:[pdf.getPage(n).ref,'Fit']})
   const a=entry(0,'Chapter one'),b=entry(2,'Conclusion')
   const first=ctx.register(a),last=ctx.register(b)
   a.set(PDFName.of('Next'),last);b.set(PDFName.of('Prev'),first)
   root.set(PDFName.of('First'),first);root.set(PDFName.of('Last'),last)
   pdf.catalog.set(PDFName.of('Outlines'),ref)
   return [...await pdf.save()]
  })
  const file={name:'Book.pdf',mimeType:'application/pdf',buffer:Buffer.from(doc)}
  const open=async files=>{await p.locator('#source').setInputFiles(files);await p.locator('.ink').waitFor()}
  await open([file,file])
  await click('Bookmarks')
  await p.getByText(/Chapter one/).first().waitFor()
  await click('Export section')
  assert.equal(await p.locator('dialog input').nth(1).inputValue(),'1,2')
  await p.getByLabel('Pages',{exact:true}).fill('2,5,3')
  await click('Check size')
  await p.getByText('Actual export size').waitFor()
  const d=p.waitForEvent('download');await click('Download PDF')
  const path='.checks/section-'+engine.name()+'.pdf'
  await (await d).saveAs(path)
  await open(path)
  await p.locator('.textLayer span').filter({hasText:'Second'}).waitFor()
  assert.equal(await p.locator('.thumbs button').count(),3)
  await click('Next page')
  await p.locator('.textLayer span').filter({hasText:'First'}).waitFor()
  await click('Next page')
  await p.locator('.textLayer span').filter({hasText:'Third'}).waitFor()
  await p.keyboard.press('Control+f')
  await p.getByLabel('Find text').fill('Excluded')
  await p.getByText(/No matches/).waitFor()
  await click('Toggle panel')
  await click('Focus')
  assert.equal(await p.locator('#tools').isVisible(),false)
  await p.keyboard.press('Escape')
  await open(file)
  await p.locator('.textLayer span').filter({hasText:'First'}).waitFor()
  assert.equal(await p.locator('aside').isVisible(),false)
  await click('Pages')
  await click('Bookmarks')
  await p.getByLabel('Bookmark this page').fill('Personal')
  await click('Save bookmark')
  await click('Bookmarks');await p.locator('.outline .pageBtn').filter({hasText:'Personal'}).waitFor()
  await click('Close')
  await click('Export');await click('Current')
  await p.getByLabel('PDF output').selectOption('pdf')
  await p.getByLabel('Image quality').selectOption('2')
  const flat=p.waitForEvent('download');await click('Export PDF')
  const picture='.checks/flat-'+engine.name()+'.pdf'
  await (await flat).saveAs(picture)
  await p.locator('#source').setInputFiles(picture)
  await p.locator('.docHead strong').filter({hasText:'flat-'}).waitFor()
  await p.locator('.ink').waitFor()
  assert.equal(await p.locator('.thumbs button').count(),1)
  assert.equal(await p.locator('.textLayer span').count(),0)
  const formFile=await p.evaluate(async()=>{
   const pdf=await PDFLib.PDFDocument.create()
   const pg=pdf.addPage([300,480])
   const field=pdf.getForm().createTextField('Example')
   field.addToPage(pg,{x:15,y:200,width:196,height:28})
   field.setText('Filled example')
   return [...await pdf.save()]
  })
  await open({name:'Form.pdf',mimeType:'application/pdf',buffer:Buffer.from(formFile)})
  await p.getByText('Form',{exact:true}).waitFor()
  // A filled form keeps its words as part of the page.
  await click('Export');const filled=p.waitForEvent('download');await click('Export PDF')
  const baked='.checks/form-'+engine.name()+'.pdf';await (await filled).saveAs(baked)
  await p.locator('#source').setInputFiles(baked);await p.locator('.docHead strong').filter({hasText:'form-'}).waitFor()
  await p.locator('.textLayer span').filter({hasText:'Filled example'}).waitFor()
  assert.deepEqual(errors,[])
  console.log(engine.name(),'exports passed')
 }finally{await browser.close()}
}
