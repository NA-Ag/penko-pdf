import type {PDFDocument,PDFFont,PDFPage,PDFRawStream} from 'pdf-lib'
import {dispose,loadPDF,pageText,type Source} from './documents'
import type {PageEntry} from './model'

export interface TextRun{text:string;bytes:Uint8Array;face:string;start:number;end:number;index:number}
export interface TextEditor{runs:TextRun[];fonts:Map<string,PDFFont>;doc:PDFDocument;page:PDFPage;streams:PDFRawStream[];before:string}

// Accept simple, visible standard-font text runs only. Treat stream offsets as bytes.
function sourceRuns(page:PDFPage,stream:PDFRawStream,index:number):TextRun[]{
 const {PDFName,PDFString,PDFHexString,PDFDict,decodePDFRawStream}=PDFLib
 const key=PDFName.of
 const bytes=decodePDFRawStream(stream).decode()
 if(bytes.length>4000000)return []
 let raw=''
 for(let i=0;i<bytes.length;i+=16384)raw+=String.fromCharCode(...bytes.subarray(i,i+16384))
 const fonts=page.node.Resources()?.lookupMaybe(key('Font'),PDFDict)
 const tokens=/%[^\r\n]*|\((?:\\[\s\S]|[^()\\])*\)|<[\da-fA-F\s]*>|<<|>>|\/?[^\s()<>\[\]{}%/]+|\S/g
 let prev='',last='',font=false,offset=0,face=''
 const runs:TextRun[]=[]
 for(const m of raw.matchAll(tokens)){
  const op=m[0]
  if(op.startsWith('%'))continue
  if(['(',')','BI','Tr','Do','gs','BDC'].includes(op))return []
  if(op==='BT'||op==='Q')font=false
  if(op==='Tf'){
   const f=prev.startsWith('/')?fonts?.lookupMaybe(key(prev.slice(1)),PDFDict):undefined
   const value=(name:string)=>String(f?.lookup(key(name)))
   face=value('BaseFont').slice(1)
   font=!!f&&value('Subtype')==='/Type1'&&value('Encoding')==='/WinAnsiEncoding'&&
    /^\/(Helvetica|Times|Courier)(-(Bold|Roman|Italic|Oblique|BoldItalic|BoldOblique))?$/.test(value('BaseFont'))&&!f.has(key('ToUnicode'))
  }
  if(font&&op==='Tj'&&/^(\(|<[\da-fA-F])/.test(last)){
   const encoded=last.startsWith('(')?PDFString.of(last.slice(1,-1)):PDFHexString.of(last.slice(1,-1))
   const text=new TextDecoder('windows-1252').decode(encoded.asBytes())
   if(text.trim()&&text.length<=500&&!/[\x00-\x1f]/.test(text))runs.push({text,bytes,face,start:offset,end:offset+last.length,index})
  }
  prev=last;last=op;offset=m.index
 }
 return runs
}
/** Reads the lines that can be replaced safely, or throws when there are none. */
export async function openTextEditor(p:PageEntry,src:Source):Promise<TextEditor>{
 const {PDFDocument,PDFName,PDFArray,PDFRawStream}=PDFLib
 const original=await PDFDocument.load(src.data.slice(),{updateMetadata:false})
 if(['AcroForm','OCProperties'].some(k=>original.catalog.has(PDFName.of(k)))||original.getPage(p.num-1).node.Annots()?.size())throw Error()
 const doc=await PDFDocument.create()
 const [page]=await doc.copyPages(original,[p.num-1])
 doc.addPage(page)
 const content=page.node.Contents()
 const objects=content instanceof PDFArray?content.asArray().map(ref=>doc.context.lookup(ref)):[content]
 const streams=objects.map(s=>{if(!(s instanceof PDFRawStream))throw Error();return s})
 const before=await pageText(p,src)
 const runs=streams.flatMap((stream,index)=>sourceRuns(page,stream,index)).filter(r=>before.includes(r.text))
 if(!runs.length)throw Error()
 const fonts=new Map<string,PDFFont>()
 for(const face of new Set(runs.map(r=>r.face)))fonts.set(face,await doc.embedFont(face))
 return {runs,fonts,doc,page,streams,before}
}
/** How many lines from this one on can be edited together. */
export function linesTogether({runs}:TextEditor,first:number){
 let count=1
 for(let j=first+1;j<Math.min(runs.length,first+20);j++,count++){
  const r=runs[j],prev=runs[j-1]
  if(prev.index!==r.index||r.face!==prev.face||r.start-prev.end>100||
   !/^\s*Tj\s*T\*\s*$/.test(String.fromCharCode(...r.bytes.subarray(prev.end,r.start))))break
 }
 return count
}
export function replacementLines(font:PDFFont,chosen:TextRun[],text:string,wrap:boolean):string[]{
 if(!wrap)return text.split('\n')
 const words=text.trim().split(/\s+/)
 const values=chosen.map(run=>{
  const width=font.widthOfTextAtSize(run.text,12)
  let line=''
  while(words.length){
   const trial=line?line+' '+words[0]:words[0]
   if(font.widthOfTextAtSize(trial,12)>width+.01)break
   line=trial;words.shift()
  }
  return line
 })
 return words.length?[]:values
}
/** Throws when the text cannot be written with the original font. */
export function checkReplacement(font:PDFFont,chosen:TextRun[],values:string[]){
 if(values.length!==chosen.length||values.some(v=>!v.trim()||v.length>500))throw Error()
 return {
  wider:values.some((v,i)=>font.widthOfTextAtSize(v,12)>font.widthOfTextAtSize(chosen[i].text,12)+.01),
  same:values.every((v,i)=>v===chosen[i].text)
 }
}
/** Writes the change to a new one-page PDF and reads it back to confirm only that text changed. */
export async function replaceText({fonts,doc,page,streams,before}:TextEditor,chosen:TextRun[],values:string[],name:string,maxBytes:number):Promise<Source>{
 const run=chosen[0],font=fonts.get(run.face)!,end=chosen.at(-1)!.end
 const encoded=new TextEncoder().encode(values.map(v=>font.encodeText(v).toString()).join(' Tj T* '))
 const data=new Uint8Array(run.bytes.length+encoded.length-(end-run.start))
 data.set(run.bytes.subarray(0,run.start));data.set(encoded,run.start)
 data.set(run.bytes.subarray(end),run.start+encoded.length)
 const refs=streams.map((s,i)=>doc.context.register(i===run.index?doc.context.flateStream(data):s))
 page.node.set(PDFLib.PDFName.of('Contents'),doc.context.obj(refs))
 const bytes=await doc.save() as Uint8Array<ArrayBuffer>
 if(bytes.length>maxBytes)throw Error()
 const next=await loadPDF(name,bytes)
 try{
  const normalize=(text:string)=>text.trim().replace(/\s+/g,' ')
  const old=normalize(before),expected=normalize(await pageText({src:0,num:1,angle:0,marks:[]},next))
  const target=normalize(chosen.map(r=>r.text).join(' ')),value=normalize(values.join(' '))
  for(let pos=old.indexOf(target);pos>=0;pos=old.indexOf(target,pos+1)){
   if(old.slice(0,pos)+value+old.slice(pos+target.length)===expected)return next
  }
  throw Error()
 }catch(e){dispose([next]);throw e}
}
