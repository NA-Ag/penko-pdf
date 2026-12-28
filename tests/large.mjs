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
  const file=await p.evaluate(()=>{
   const d=new jspdf.jsPDF()
   for(let i=1;i<=250;i++){
    if(i>1)d.addPage()
    d.text('Section '+i+' of 250',24,36)
   }
   return [...new Uint8Array(d.output('arraybuffer'))]
  })
  await p.locator('#source').setInputFiles({name:'Long report.pdf',mimeType:'application/pdf',buffer:Buffer.from(file)})
  await p.locator('.textLayer span').first().waitFor()
  await p.keyboard.press('End')
  await p.getByText('Section 250 of 250',{exact:true}).waitFor()
  await p.locator('.thumbs button.active canvas').waitFor()
  assert.ok(await p.locator('.thumbs canvas').count()<15)
  await p.keyboard.press('Home')
  await p.getByText('Section 1 of 250',{exact:true}).waitFor()
  await p.keyboard.press('Control+f')
  await p.getByLabel('Find text').fill('Section 197 of 250')
  await p.locator('aside .pageBtn').first().click()
  await p.locator('.textLayer .found').first().waitFor()
  await click('Settings');await click('Español')
  await p.setViewportSize({width:360,height:740})
  await click('Exportar')
  await click('Impares')
  assert.equal((await p.getByLabel('Páginas',{exact:true}).inputValue()).split(',').length,125)
  const box=p.locator('#box')
  assert.ok(await box.evaluate(n=>n.scrollWidth<=n.clientWidth+1))
  await p.screenshot({path:'.checks/exp-'+engine.name()+'.png'})
  assert.deepEqual(errors,[])
  console.log(engine.name(),'large passed')
 }finally{await browser.close()}
}
