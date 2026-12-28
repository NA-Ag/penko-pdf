import {chromium,firefox} from '../../penko-writer/node_modules/playwright/index.mjs'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import fs from 'node:fs'
for(const engine of [chromium,firefox]){
 const browser=await engine.launch()
 const p=await browser.newPage({offline:true,locale:'en-US',serviceWorkers:'block',viewport:{width:1366,height:820}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.setDefaultTimeout(6000)
 const goto=path=>p.goto(pathToFileURL(path).href)
 const click=name=>p.getByRole('button',{name,exact:true}).first().click()
 const base='.checks/'+engine.name()+'-office.'
 async function office(label){
  await click('Tools');await click('Penko Office');await click(label)
 }
 async function save(label,ext){
  const d=p.waitForEvent('download')
  await click(label)
  const file=await d
  assert.ok(file.suggestedFilename().endsWith('.'+ext))
  await file.saveAs(base+ext)
 }
 async function load(folder,name,ext){
  await goto('../penko-'+folder+'/dist/Penko-'+name+'.html')
  await p.locator('#file').setInputFiles(base+ext)
 }
 try{
  await goto('dist/Penko-PDF.html')
  await click('Try an example')
  await p.locator('.ink').waitFor()
  await office('Writer · Editable text')
  await click('Review text')
  await p.getByLabel('Page text').fill('PDF Writer <img src=x> & café')
  await save('Download HTML','html')
  assert.ok(fs.readFileSync(base+'html','utf8').includes('&lt;img'))
  await office('Thought · Notebook')
  await click('Review text')
  await save('Download notebook','pthought')
  await office('Show · Slides from pages')
  await save('Download slides','pshow')
  await office('Paint · Page or crop')
  await p.getByText(/px$/).first().waitFor()
  const box=await p.locator('.officeCrop').boundingBox()
  await p.mouse.move(box.x+.1*box.width,box.y+.1*box.height)
  await p.mouse.down()
  await p.mouse.move(box.x+.6*box.width,box.y+.6*box.height,{steps:6})
  await p.mouse.up()
  await save('Download PNG','png')
  await office('Calc · Table to CSV')
  await p.locator('td input').first().fill('Office test')
  await save('Download CSV','csv')
  await load('present','Show','pshow')
  await p.locator('svg image[href^="data:image/jpeg"]').first().waitFor()
  console.log('Show ok')
  await load('thought','Thought','pthought')
  await p.getByText(/Ice under the lens/).first().waitFor()
  console.log('Thought ok')
  await load('paint','Paint','png')
  await p.waitForFunction(()=>W>860&&W<930&&H>1230&&H<1290)
  console.log('Paint ok')
  await load('calc','Calc','csv')
  await click('Open workbook')
  await p.fill('#address','A1');await p.press('#address','Enter')
  await p.locator('#scroll[aria-label="A1 Office test"]').waitFor()
  console.log('Calc ok')
  // Serve only the checked-in local Writer build through an intercepted origin.
  await p.route('**/*',async route=>{
   const url=new URL(route.request().url())
   if(url.origin!=='http://127.0.0.1:5299'||!/^\/[a-zA-Z0-9_./-]*$/.test(url.pathname)||url.pathname.includes('..'))return route.abort()
   const file='../penko-writer/dist'+(url.pathname==='/'?'/index.html':url.pathname)
   if(fs.existsSync(file)&&fs.statSync(file).isFile())return route.fulfill({path:file})
   return route.abort()
  })
  // Firefox blocks even intercepted origins in offline mode. All requests are fulfilled from disk or aborted.
  if(engine===firefox)await p.context().setOffline(false)
  await p.goto('http://127.0.0.1:5299/')
  await p.locator('#writer-choice ~ button').first().click()
  await click('Import')
  await p.locator('input[accept*=".html"]').first().setInputFiles(base+'html')
  await p.locator('[contenteditable=true]').filter({hasText:'PDF Writer <img src=x> & café'}).first().waitFor()
  console.log('Writer ok')
  assert.deepEqual(errors,[])
  console.log(engine.name(),'Office passed')
 }catch(e){console.log((await p.locator('body').innerText()).slice(0,450).replaceAll('\n',' '),errors);throw e}
 finally{await browser.close()}
}
