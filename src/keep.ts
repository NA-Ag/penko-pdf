import type {PDFDict,PDFDocument,PDFName,PDFPage,PDFRef} from 'pdf-lib'
import {outlineOf,type Source} from './documents'
import type {PageEntry} from './model'

const name=(s:string):PDFName=>PDFLib.PDFName.of(s)
// Marks that programs draw by themselves when the file has no picture of them.
const drawn='Highlight Underline StrikeOut Squiggly Ink Square Circle Line FreeText Polygon PolyLine Stamp'.split(' ')

/** Draws notes, marks and filled form fields as part of the page, using the look stored in the file. */
export function bakeAnnotations(origin:PDFDocument,page:PDFPage){
 const {context}=origin,{PDFDict,PDFName,PDFNumber,PDFRef,PDFStream,PDFArray}=PDFLib
 for(const ref of page.node.Annots()?.asArray()??[]){
  const a=context.lookup(ref,PDFDict),kind=a.lookup(name('Subtype'))?.toString().slice(1)??''
  if(kind==='Link'||kind==='Popup')continue
  const flags=a.lookupMaybe(name('F'),PDFNumber)?.asNumber()??0
  if(flags&(2|32))continue
  let holder:PDFDict|undefined=a.lookupMaybe(name('AP'),PDFDict),key=name('N')
  const states=holder?.lookup(key)
  if(states instanceof PDFDict){
   const state=a.lookup(name('AS'))
   holder=states;key=state instanceof PDFName?state:name('Off')
   if(!holder.has(key))continue
  }
  const look=holder?.lookup(key),target=holder?.get(key)
  if(!(look instanceof PDFStream)||!(target instanceof PDFRef)){
   // A value without a picture would be lost without notice.
   if(drawn.includes(kind)||kind==='Widget'&&(a.has(name('V'))||a.lookupMaybe(name('Parent'),PDFDict)?.has(name('V'))))throw Error()
   continue
  }
  const numbers=(d:PDFDict,k:string)=>d.lookupMaybe(name(k),PDFArray)?.asArray().map(n=>{const v=context.lookup(n);if(!(v instanceof PDFNumber))throw Error();return v.asNumber()})
  const box=numbers(look.dict,'BBox'),rect=numbers(a,'Rect'),[A,B,C,D,E,F]=numbers(look.dict,'Matrix')??[1,0,0,1,0,0]
  if(box?.length!==4||rect?.length!==4)throw Error()
  const corners=[[0,1],[2,1],[2,3],[0,3]].map(([i,j])=>[A*box[i]+C*box[j]+E,B*box[i]+D*box[j]+F])
  const span=(list:number[])=>[Math.min(...list),Math.max(...list)]
  const [x0,x1]=span(corners.map(c=>c[0])),[y0,y1]=span(corners.map(c=>c[1])),[l,r]=span([rect[0],rect[2]]),[b,t]=span([rect[1],rect[3]])
  const sx=x1>x0?(r-l)/(x1-x0):1,sy=y1>y0?(t-b)/(y1-y0):1
  look.dict.set(name('Type'),name('XObject'));look.dict.set(name('Subtype'),name('Form'))
  const tag=page.node.newXObject('Mark',target)
  page.pushOperators(PDFLib.pushGraphicsState(),PDFLib.concatTransformationMatrix(sx,0,0,sy,l-x0*sx,b-y0*sy),PDFLib.drawObject(tag),PDFLib.popGraphicsState())
 }
}
/** Adds web links again, and links to pages that are part of the copy. */
export async function keepLinks(out:PDFDocument,result:PDFPage[],pages:PageEntry[],sources:Source[]){
 for(const [n,p] of pages.entries()){
  const {doc}=sources[p.src]
  let list
  try{list=await (await doc.getPage(p.num)).getAnnotations()}catch{continue}
  for(const a of list){
   if(a.subtype!=='Link'||!a.rect?.every(Number.isFinite))continue
   const base={Type:'Annot',Subtype:'Link',Rect:a.rect,Border:[0,0,0]}
   if(a.url){
    if(!/^(https?|mailto):/i.test(a.url))continue
    const url=a.url.replace(/[()\\]|[^!-~]/g,c=>encodeURIComponent(c).replace('(','%28').replace(')','%29'))
    result[n].node.addAnnot(out.context.register(out.context.obj({...base,A:{Type:'Action',S:'URI',URI:PDFLib.PDFString.of(url)}})))
   }else if(a.dest)try{
    const dest=typeof a.dest==='string'?await doc.getDestination(a.dest):a.dest
    if(!dest?.[0])continue
    const num=1+(typeof dest[0]==='number'?dest[0]:await doc.getPageIndex(dest[0])),at=pages.findIndex(q=>q.src===p.src&&q.num===num)
    if(at>=0)result[n].node.addAnnot(out.context.register(out.context.obj({...base,Dest:[result[at].ref,'Fit']})))
   }catch{/* A broken link is left out. */}
  }
 }
}
interface Heading{title:string;at:number;depth:number}
interface Branch extends Heading{ref:PDFRef;children:Branch[]}
/** Adds the bookmarks of every file, and the personal ones, for the pages in the copy. */
export async function keepBookmarks(out:PDFDocument,result:PDFPage[],pages:PageEntry[],sources:Source[]){
 const list:Heading[]=[]
 for(const src of new Set(pages.map(p=>p.src)))for(const {num,depth,name:title} of await outlineOf(sources[src]).catch(()=>[])){
  const at=pages.findIndex(p=>p.src===src&&p.num===num)
  if(at>=0&&title.trim())list.push({title,at,depth})
 }
 pages.forEach((p,at)=>{if(p.bookmark)list.push({title:p.bookmark,at,depth:0})})
 if(!list.length)return
 const {context,catalog}=out,top:Branch[]=[],open:Branch[]=[]
 for(const h of list){
  const b={...h,ref:context.nextRef(),children:[]}
  while(open.length&&open.at(-1)!.depth>=h.depth)open.pop()
  ;(open.at(-1)?.children??top).push(b);open.push(b)
 }
 const root=context.nextRef()
 const write=(branches:Branch[],parent:PDFRef)=>branches.forEach((b,i)=>{
  const dict=context.obj({Parent:parent,Dest:[result[b.at].ref,'Fit'],...(branches[i-1]?{Prev:branches[i-1].ref}:{}),...(branches[i+1]?{Next:branches[i+1].ref}:{}),
   ...(b.children.length?{First:b.children[0].ref,Last:b.children.at(-1)!.ref,Count:-b.children.length}:{})})
  dict.set(name('Title'),PDFLib.PDFHexString.fromText(b.title));context.assign(b.ref,dict);write(b.children,b.ref)
 })
 write(top,root)
 context.assign(root,context.obj({Type:'Outlines',First:top[0].ref,Last:top.at(-1)!.ref,Count:top.length}));catalog.set(name('Outlines'),root)
}
