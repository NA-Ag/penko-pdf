import type {PDFDocument,PDFPage} from 'pdf-lib'
import type {Source} from './documents'
import {bakeAnnotations,keepBookmarks,keepLinks} from './keep'
import {shrinkPictures} from './shrink'
import {redacted,type Mark,type PageEntry,type Point} from './model'
import {context,newCanvas,paintMark,release,toBlob} from './paint'

// Draw inserted text and images in page coordinates, using overlays for unsupported glyphs.
async function bitmapMarks(out:PDFDocument,page:PDFPage,marks:Mark[],rotation:number){
 if(!marks.length)return
 const {x,y,width,height}=page.getCropBox()
 const w=rotation%180?height:width,h=rotation%180?width:height
 if(!(w>0&&h>0&&w<=14400&&h<=14400))throw Error()
 const scale=Math.min(3,Math.sqrt(8000000/(w*h)),8192/Math.max(w,h))
 const canvas=newCanvas(Math.ceil(w*scale),Math.ceil(h*scale)),ctx=context(canvas)
 ctx.scale(canvas.width/w,canvas.height/h)
 for(const a of marks)paintMark(ctx,a,w,h)
 const image=await out.embedPng(await (await toBlob(canvas)).arrayBuffer())
 release(canvas)
 page.drawImage(image,{
  x:x+([90,180].includes(rotation)?width:0),
  y:y+([180,270].includes(rotation)?height:0),
  width:w,height:h,rotate:PDFLib.degrees(rotation)
 })
}
function pagePoint(page:PDFPage,rotation:number,[a,b]:Point){
 const {x,y,width:w,height:h}=page.getCropBox()
 const [u,v]=rotation===90?[b,a]:rotation===180?[1-a,b]:rotation===270?[1-b,1-a]:[a,1-b]
 return {x:x+u*w,y:y+v*h}
}
const ink=(c:string)=>{const [r,g,b]=[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)/255);return PDFLib.rgb(r,g,b)}
async function addMarks(out:PDFDocument,page:PDFPage,p:PageEntry,rotation:number){
 let pending:Mark[]=[]
 async function flush(){
  await bitmapMarks(out,page,pending,rotation)
  pending=[]
 }
 for(const a of p.marks){
  if(a.kind==='field')continue
  if(a.kind==='watermark'){
   const font=await out.embedFont(PDFLib.StandardFonts.HelveticaBold)
   try{font.encodeText(a.text)}catch{pending.push(a);continue}
   await flush()
   const {width,height}=page.getCropBox(),[w,h]=rotation%180?[height,width]:[width,height],[pw,ph]=a.angle%180?[h,w]:[w,h]
   const size=Math.min(ph*.22,.78*Math.hypot(pw,ph)/font.widthOfTextAtSize(a.text,1)),degrees=rotation-a.angle+Math.atan2(ph,pw)*180/Math.PI,r=degrees*Math.PI/180
   const middle=pagePoint(page,rotation,a.points[0]),back=font.widthOfTextAtSize(a.text,size)/2,down=size*.35
   page.drawText(a.text,{x:middle.x-Math.cos(r)*back+Math.sin(r)*down,y:middle.y-Math.sin(r)*back-Math.cos(r)*down,size,font,opacity:.16,rotate:PDFLib.degrees(degrees),color:ink(a.color)})
   continue
  }
  if(a.kind!=='text'&&a.kind!=='image'){pending.push(a);continue}
  const angle=rotation-a.angle,r=angle*Math.PI/180
  const base=pagePoint(page,rotation,a.points[0])
  const location=(offset:number)=>({x:base.x+Math.sin(r)*offset,y:base.y-Math.cos(r)*offset,rotate:PDFLib.degrees(angle)})
  if(a.kind==='image'){
   await flush()
   const img=await out.embedPng(a.data)
   const width=a.size*50,height=width*a.ratio
   page.drawImage(img,{...location(height),width,height})
  }else{
   const font=await out.embedFont(PDFLib.StandardFonts.Helvetica)
   const lines=a.text.split('\n')
   try{for(const line of lines)font.encodeText(line)}catch{pending.push(a);continue}
   await flush()
   lines.forEach((line,i)=>page.drawText(line,{...location(a.size*(.84+i*1.24)),size:a.size,font,color:ink(a.color)}))
  }
 }
 await flush()
}
function addWidgets(out:PDFDocument,page:PDFPage,p:PageEntry){
 for(const a of p.marks){
  if(a.kind!=='field')continue
  const rotation=page.getRotation().angle
  const lo=pagePoint(page,rotation,a.points[0]),hi=pagePoint(page,rotation,a.points[1])
  const form=out.getForm()
  let name=a.label,i=1
  while(form.getFieldMaybe(name))name=a.label+' '+(++i)
  const width=Math.abs(hi.x-lo.x),height=Math.abs(hi.y-lo.y)
  if(Math.min(width,height)<3)throw Error()
  const place={x:Math.min(lo.x,hi.x),y:Math.min(lo.y,hi.y),...(rotation%180?{width:height,height:width}:{width,height}),rotate:PDFLib.degrees(rotation),borderWidth:1}
  if(a.type==='check')form.createCheckBox(name).addToPage(page,place)
  else form.createTextField(name).addToPage(page,place)
 }
}
/** Copies pages with their original content. Returns nothing when the work was cancelled. */
export async function nativeCopy(pages:PageEntry[],sources:Source[],step:()=>void,live:()=>boolean,small=false):Promise<Blob|undefined>{
 if(pages.some(redacted))throw Error()
 const {PDFDocument,PDFName}=PDFLib
 interface Entry{index:number;p:PageEntry}
 const out=await PDFDocument.create(),result:PDFPage[]=[],groups=new Map<number,Entry[]>()
 let done=0
 for(const [index,p] of pages.entries()){
  if(!groups.has(p.src))groups.set(p.src,[])
  groups.get(p.src)!.push({index,p})
 }
 for(const [src,entries] of groups){
  if(!live())return
  const origin=await PDFDocument.load(sources[src].data.slice(),{updateMetadata:false,throwOnInvalidObject:true})
  if(origin.isEncrypted||origin.catalog.has(PDFName.of('OCProperties')))throw Error()
  // A page's own links are removed, so none can bring in a page that was not chosen.
  for(const {p} of entries){
   if(!live())return
   const page=origin.getPage(p.num-1),{node}=page
   bakeAnnotations(origin,page)
   for(const key of ['Annots','AA','AF','B','PresSteps','Metadata','Thumb','PieceInfo'])node.delete(PDFName.of(key))
  }
  // Batch distinct pages so shared fonts and images are copied just once.
  const unique=new Map<number,Entry>(),duplicates:Entry[]=[]
  for(const e of entries){
   if(unique.has(e.p.num))duplicates.push(e)
   else unique.set(e.p.num,e)
  }
  for(const batch of [[...unique.values()],...duplicates.map(e=>[e])]){
   if(!live())return
   const copied=await out.copyPages(origin,batch.map(e=>e.p.num-1))
   for(const [i,{index,p}] of batch.entries()){
    if(!live())return
    const page=copied[i],angle=((page.getRotation().angle+p.angle)%360+360)%360
    if(angle%90)throw Error()
    page.setRotation(PDFLib.degrees(angle))
    await addMarks(out,page,p,angle)
    result[index]=page
    step()
    if(++done%20===0)await new Promise(r=>setTimeout(r,0))
   }
  }
 }
 if(!live())return
 for(const [n,page] of result.entries()){out.addPage(page);addWidgets(out,page,pages[n])}
 await keepLinks(out,result,pages,sources);await keepBookmarks(out,result,pages,sources)
 if(small)await shrinkPictures(out,live)
 if(!live())return
 return new Blob([await out.save({updateFieldAppearances:false}) as Uint8Array<ArrayBuffer>],{type:'application/pdf'})
}

/** A recognised word and its place as fractions of the page. */
export type Word=[text:string,x:number,y:number,width:number,height:number]
export function addSearchLayer(pdf:JsPDF,words:Word[],w:number,h:number){
 for(const [text,x,y,width,height] of words){
  // Standard Helvetica uses WinAnsi. Never emit unsupported multi-byte strings.
  const label=text.replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/[–—]/g,'-').replace(/[^\x20-\x7e\xa0-\xff]/g,'').trim()
  if(!label)continue
  pdf.setFontSize(height*h)
  const advance=pdf.getTextWidth(label)
  if(advance>0)pdf.text(label,x*w,y*h,{renderingMode:'invisible',horizontalScale:width*w/advance})
 }
}
