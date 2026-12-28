import {chromium,firefox} from '../../penko-writer/node_modules/playwright/index.mjs'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import fs from 'node:fs'
fs.mkdirSync('.checks',{recursive:true})
// Scrolling, zoom, moving marks, numbering, links, notes, smaller files, passwords, pictures and printing.
const only=process.argv[2]
for(const engine of [chromium,firefox]){
 if(only&&engine.name()!==only)continue
 const b=await engine.launch(),p=await b.newPage({locale:'en-US',viewport:{width:1366,height:820}}),errors=[]
 try{
  p.setDefaultTimeout(6000);p.on('pageerror',e=>errors.push(e.message))
  await p.addInitScript(()=>{window.printed=0;window.print=()=>{window.printed=document.querySelectorAll('#printed img').length;window.dispatchEvent(new Event('afterprint'))}})
  await p.goto(pathToFileURL('dist/Penko-PDF.html').href)
  const click=n=>p.getByRole('button',{name:n,exact:true}).first().click(),press=k=>p.keyboard.press(k),drop=n=>'.checks/'+n+'-'+engine.name()+'.pdf'
  const page=()=>p.locator('input[aria-label="Page"]').inputValue(),is=async(read,v,name)=>{let got;for(let i=0;i<60;i++){got=await read();if(JSON.stringify(got)===JSON.stringify(v))return;await p.waitForTimeout(50)}assert.deepEqual(got,v,name)}
  const tool=async n=>{await click('Tools');await p.locator('dialog').getByRole('button',{name:n,exact:true}).click()}
  const save=async(name,button='Export PDF')=>{const d=p.waitForEvent('download');await p.locator('dialog').getByRole('button',{name:button,exact:true}).click();await (await d).saveAs(drop(name));return drop(name)}
  const open=async f=>{await p.locator('#source').setInputFiles(f);const discard=p.getByRole('button',{name:'Discard and continue'});await p.waitForTimeout(250);if(await discard.count())await discard.click();await p.locator('.ink').waitFor()}

  // A book with links, a note, a filled field, bookmarks and a large picture.
  const book=await p.evaluate(async()=>{
   const {PDFDocument,PDFName,PDFString,StandardFonts,rgb}=PDFLib,d=await PDFDocument.create(),font=await d.embedFont(StandardFonts.Helvetica),c=d.context
   const pages=[1,2,3,4].map(n=>{const g=d.addPage([500,700]);g.drawText('This is sheet number '+n,{x:50,y:600,size:20,font});g.drawText('A second line of words here',{x:50,y:570,size:20,font});return g})
   const canvas=document.createElement('canvas');canvas.width=canvas.height=2000;const x=canvas.getContext('2d')
   for(let i=0;i<4000;i++){x.fillStyle='hsl('+i%360+' 70% 60%)';x.fillRect(Math.random()*2000,Math.random()*2000,90,90)}
   pages[1].drawImage(await d.embedJpg(canvas.toDataURL('image/jpeg',.95)),{x:50,y:100,width:300,height:300})
   const field=d.getForm().createTextField('Name');field.setText('Filled');field.addToPage(pages[2],{x:50,y:300,width:200,height:30})
   const look=c.register(c.stream('1 0 0 rg 0 0 100 50 re f',{Type:'XObject',Subtype:'Form',BBox:[0,0,100,50]}))
   pages[3].node.addAnnot(c.register(c.obj({Type:'Annot',Subtype:'Square',Rect:[200,300,300,350],F:4,AP:{N:look}})))
   const add=(n,o)=>pages[n].node.addAnnot(c.register(c.obj({Type:'Annot',Subtype:'Link',Border:[0,0,0],...o})))
   add(0,{Rect:[50,590,250,620],A:{S:'URI',URI:PDFString.of('https://penkosoftware.org/a(1)')}});add(0,{Rect:[50,560,250,585],Dest:[pages[2].ref,'Fit']});add(0,{Rect:[50,500,250,520],A:{S:'URI',URI:PDFString.of('javascript:alert(1)')}})
   const root=c.nextRef(),one=c.register(c.obj({Title:PDFString.of('Third sheet'),Parent:root,Dest:[pages[2].ref,'Fit']}));c.assign(root,c.obj({Type:'Outlines',First:one,Last:one,Count:1}));d.catalog.set(PDFName.of('Outlines'),root)
   return [...await d.save()]
  })
  const file={name:'Book.pdf',mimeType:'application/pdf',buffer:Buffer.from(book)}
  await open(file);await p.locator('.textLayer span').first().waitFor()

  // The pages follow one another, and the number follows them.
  assert.equal(await page(),'1');const area=await p.locator('#work').boundingBox();await p.mouse.move(area.x+area.width/2,area.y+area.height/2)
  await p.mouse.wheel(0,820);await is(page,'2','scrolled');await press('End');await is(page,'4','end');await press('Home');await is(page,'1','home')
  await press('ArrowRight');await is(page,'2');await press('ArrowLeft');await is(page,'1');await press('PageDown');await is(page,'2','page down');await press('Home');await is(page,'1')
  const width=()=>p.locator('.page').evaluate(n=>n.getBoundingClientRect().width),before=await width()
  await press('Control+=');assert.ok(await width()>before*1.2);await press('Control+1');assert.equal(Math.round(await width()),500);await press('Control+2');await is(async()=>await width()>area.width-60,true,'width');await press('Control+0');await is(async()=>Math.abs(await width()-before)<2,true,'fit')

  // Pages are reordered by dragging them in the list.
  await p.locator('.thumbs button').nth(0).dragTo(p.locator('.thumbs button').nth(1));await is(()=>p.locator('.thumbs button').nth(0).getAttribute('title'),'Book.pdf · 2','dragged');await press('Control+z');await is(()=>p.locator('.thumbs button').nth(0).getAttribute('title'),'Book.pdf · 1');await press('Home');await p.locator('.page .textLayer span').filter({hasText:'number 1'}).waitFor()
  // Selected words are highlighted by lines.
  const spans=p.locator('.page .textLayer span'),first=await spans.nth(0).boundingBox();const second=await spans.filter({hasText:'second line'}).boundingBox()
  await p.mouse.move(first.x+2,first.y+first.height/2);await p.mouse.down();await p.mouse.move(second.x+second.width-3,second.y+second.height/2,{steps:8});await p.mouse.up()
  await click('Highlight');await click('Marks');await is(()=>p.locator('#panel').getByText('Highlight',{exact:true}).count(),2,'two bands')
  await press('Control+z')
  // A text is placed, dragged, resized and deleted.
  await click('Text');const at=async(x,y)=>{const r=await p.locator('.page').boundingBox();return [r.x+x*r.width/500,r.y+y*r.height/700]}
  await p.mouse.click(...await at(100,300));await p.locator('dialog textarea').fill('Movable');await click('Apply');await click('Read')
  const size=15*4,[x,y]=await at(110,306);await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(...await at(210,406),{steps:5});await p.mouse.up()
  await is(()=>p.locator('.page .ink').evaluate((c,[x,y])=>{const k=c.width/500,d=c.getContext('2d').getImageData(x*k,y*k,60*k,18*k).data;return d.some((v,i)=>i%4===3&&v)},[200,400]),true,'moved')
  assert.equal(await p.locator('.page .ink').evaluate(c=>{const k=c.width/500,d=c.getContext('2d').getImageData(90*k,290*k,80*k,40*k).data;return d.some((v,i)=>i%4===3&&v)}),false,'old place is clear');void size
  await press('Delete');await is(()=>p.locator('#panel .pageBtn').count(),0,'deleted');await press('Control+z');await is(()=>p.locator('#panel .pageBtn').count(),1)

  await tool('Page numbers and headers');await click('Add to pages');await tool('Watermark');await click('Add to pages')
  await p.waitForTimeout(200);await p.screenshot({path:'.checks/editing-'+engine.name()+'.png'})
  await click('Export');const whole=await save('whole')
  await tool('Reduce file size');const small=await save('small');assert.ok(fs.statSync(small).size<fs.statSync(whole).size*.6,'smaller '+fs.statSync(small).size+' '+fs.statSync(whole).size)
  await tool('Protect with a password');await p.getByLabel('Password to open it (optional)').fill('pingüino 7');const locked=await save('locked')
  await click('Export');await p.getByLabel('Pages',{exact:true}).fill('1,2');await save('part')
  await click('Export');await p.getByLabel('PDF output').selectOption('pdf');await p.getByLabel('Password to open it (optional)').fill('abc');await save('flat')
  await press('Control+p');await p.waitForFunction(()=>window.printed===4);assert.equal(await p.locator('#printed').count(),0)

  // The protected copy opens here too, only with its password.
  await p.locator('#source').setInputFiles(locked);await p.waitForTimeout(250);if(await p.getByRole('button',{name:'Discard and continue'}).count())await click('Discard and continue')
  await p.getByLabel('PDF password').fill('pingüino 7');await press('Enter');await p.locator('.textLayer span').filter({hasText:'number 1'}).first().waitFor()
  await is(()=>p.locator('.docHead strong').textContent(),'locked-'+engine.name())
  // Pictures become pages.
  const png=Buffer.from((await p.evaluate(()=>{const c=document.createElement('canvas');c.width=400;c.height=200;const g=c.getContext('2d');g.fillStyle='#0a0';g.fillRect(0,0,400,200);return c.toDataURL()})).split(',')[1],'base64')
  await open([{name:'photo.png',mimeType:'image/png',buffer:png},file]);await is(()=>p.locator('.docHead strong').textContent(),'photo');await p.waitForFunction(()=>document.querySelectorAll('[data-page]').length===5)
  assert.deepEqual(errors,[]);console.log('ok',engine.name())
 }catch(e){await p.screenshot({path:'.checks/editing-'+engine.name()+'.png'});console.log(errors);throw e}finally{await b.close()}
}
