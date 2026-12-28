import {spanish} from './language'
import {orderedMarks,type OutlineEntry,type PageEntry,type Point,type TextItem} from './model'
import {context,newCanvas,paintMark} from './paint'
import {engine,type PDFDoc} from './pdfjs'

export interface Source{doc:PDFDoc;data:Uint8Array<ArrayBuffer>;name:string;text:Map<number,string>;/** Needs a password to open. */locked:boolean;outline?:OutlineEntry[]}
export type PasswordPrompt=(reply:(password:string)=>void,stop:()=>void,again:boolean)=>void

export async function loadPDF(name:string,data:Uint8Array<ArrayBuffer>,prompt?:PasswordPrompt):Promise<Source>{
 const {pdf,worker}=await engine()
 const task=pdf.getDocument({data:data.slice(),worker,isEvalSupported:false,enableXfa:false,useWorkerFetch:false,disableAutoFetch:true,maxImageSize:24000000})
 let locked=false
 if(prompt)task.onPassword=(reply,reason)=>{locked=true;prompt(reply,()=>void task.destroy(),reason===2)}
 try{
  const doc=await task.promise
  if(doc.numPages>1000)throw Error()
  return {doc,data,name,text:new Map(),locked}
 }catch(e){await task.destroy();throw e}
}
export function dispose(list:Source[]){for(const s of list)s.doc.destroy().catch(()=>{})}

/** Draws one page to a canvas. Redactions are always drawn, whatever marks says. */
export async function renderPage(p:PageEntry,src:Source,factor:number,{marks=true,maxSide=8192}={}){
 const page=await src.doc.getPage(p.num)
 const rotation=(page.rotate+p.angle)%360
 const {width:w,height:h}=page.getViewport({scale:1,rotation})
 if(!(w>0&&h>0&&w<=14400&&h<=14400))throw Error()
 const scale=Math.min(factor,Math.sqrt(12000000/(w*h)),maxSide/Math.max(w,h))
 const view=page.getViewport({scale,rotation})
 const c=newCanvas(Math.ceil(view.width),Math.ceil(view.height)),ctx=context(c)
 await page.render({canvasContext:ctx,viewport:view,background:'#fff'}).promise
 ctx.scale(scale,scale)
 for(const a of orderedMarks(p))if(marks||a.kind==='redact')paintMark(ctx,a,w,h)
 return {c,w,h,scale,page,rotation}
}
export type RenderedPage=Awaited<ReturnType<typeof renderPage>>

export async function pageText(p:PageEntry,src:Source){
 const known=src.text.get(p.num)
 if(known!==undefined)return known
 const content=await (await src.doc.getPage(p.num)).getTextContent()
 const text=content.items.map(i=>(i.str||'')+(i.hasEOL?'\n':' ')).join('').trim()
 src.text.set(p.num,text)
 return text
}
export interface PositionedText extends TextItem{height:number;points:[Point,Point];end:boolean}
/** Finds text and its bounds in the page orientation on screen. */
export async function positionedText(p:PageEntry,src:Source){
 const page=await src.doc.getPage(p.num)
 const view=page.getViewport({scale:1,rotation:(page.rotate+p.angle)%360})
 const {pdf}=await engine(),content=await page.getTextContent()
 const items:PositionedText[]=[]
 for(const item of content.items){
  if(!item.str?.trim())continue
  const [a,b,c,d,x,y]=pdf.Util.transform(view.transform,item.transform)
  const length=Math.hypot(a,b),height=Math.hypot(c,d)
  if(!length||!height||!item.width)continue
  const dx=a/length*item.width*view.scale,dy=b/length*item.width*view.scale
  const bounds=(pair:number[],k:number,n:number)=>[Math.max(0,(Math.min(...pair)+Math.min(-.5*k,1.2*k)-2)/n),Math.min(1,(Math.max(...pair)+Math.max(-.5*k,1.2*k)+2)/n)]
  const [l,r]=bounds([x,x+dx],c,view.width),[top,bottom]=bounds([y,y+dy],d,view.height)
  if(l<r&&top<bottom)items.push({text:item.str,x,y,dx,dy,height,points:[[l,top],[r,bottom]],end:!!item.hasEOL})
 }
 return items
}
export async function outlineOf(src:Source):Promise<OutlineEntry[]>{
 if(src.outline)return src.outline
 const entries:OutlineEntry[]=[],doc=src.doc
 const pending=(await doc.getOutline()||[]).map(node=>({node,depth:0})).reverse()
 let visited=0
 while(pending.length&&visited++<3000){
  const {node,depth}=pending.pop()!
  try{
   const dest=typeof node.dest==='string'?await doc.getDestination(node.dest):node.dest
   if(Array.isArray(dest)&&dest[0]!=null){
    const num=1+(typeof dest[0]==='number'&&Number.isInteger(dest[0])?dest[0]:await doc.getPageIndex(dest[0]))
    if(num>=1&&num<=doc.numPages)entries.push({num,depth,name:node.title.slice(0,200)})
   }
  }catch{/* Skip unsupported destinations. Never follow external URLs. */}
  for(let j=node.items.length-1;j>=0;j--)pending.push({node:node.items[j],depth:depth+1})
 }
 return src.outline=entries
}
export function output(blob:Blob,ext:string,name:string){
 const a=document.createElement('a')
 a.download=(name||'Penko PDF')+'.'+ext;a.href=URL.createObjectURL(blob);a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
export function sample(){
 const es=spanish(),d=new jspdf.jsPDF({unit:'pt',format:'a4'})
 const labels=es?[
  ['Hielo bajo la lupa','El viaje del agua','El hielo flota porque es menos denso que el agua.'],
  ['La vida en el hielo','Una ciudad diminuta','Las algas crecen bajo el hielo y alimentan al kril.'],
  ['Diario de campo','Notas del viaje','Dibuja el paisaje y anota los colores que ves.']
 ]:[
  ['Ice under the lens','The journey of water','Ice floats because it is less dense than liquid water.'],
  ['Life on the ice','A tiny city','Algae grow under sea ice and provide food for krill.'],
  ['Field journal','Notes from the trip','Sketch the landscape and record the colours you see.']
 ]
 labels.forEach(([heading,sub,line],i)=>{
  if(i)d.addPage()
  d.setFillColor('#f8f5ee').rect(0,0,596,842,'F')
  d.setTextColor('#a53242').setFont('helvetica','bold').setFontSize(11).text('PENKO    /    '+(es?'CAMPO':'FIELD NOTES')+'     +     0'+(i+1),48,58)
  d.setTextColor('#183443').setFontSize(38).text(heading,48,130)
  d.setFillColor(['#98ced8','#82c4b7','#eab989'][i]).rect(48,170,499,278,'F')
  d.setFillColor('#fff1c4').circle(395-100*i,248,42,'F')
  d.setFillColor('#4c8796').triangle(48,375,205,235,420,375,'F')
  d.setFillColor('#f4ffff').triangle(128,304,205,235,311,304,'F')
  d.setFillColor('#25627a').rect(48,365,499,83,'F')
  d.setFillColor('#e6f9fd').triangle(211,391,394,300,497,391,'F')
  d.setFontSize(23).text(sub,48,510)
  d.setFont('helvetica','normal').setFontSize(14).text(line,48,544)
  d.setDrawColor('#cbd5d9')
  for(let y=595;y<790;y+=38)d.line(48,y,547,y)
 })
 return new File([d.output('arraybuffer')],es?'Diario polar.pdf':'Polar journal.pdf')
}
