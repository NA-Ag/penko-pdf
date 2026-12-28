import {useEffect,useRef,useState} from 'react'
import type {PDFObject} from 'pdf-lib'
import {Button,Check,Field,Select,useLive} from '../components/ui'
import {positionedText,type PositionedText,type Source} from '../documents'
import {t} from '../language'
import {redacted,selectedPages,type Mark} from '../model'
import {engine} from '../pdfjs'
import {change,close,failure,show,useStore} from '../store'
import {exportChoice} from './Export'
import {reviewRedactions} from './Marks'
import {Cancel,Option} from './Messages'

const signs:[string,string,string[]][]=[
 ['Metadata','Metadatos',['Metadata']],['Attachments','Adjuntos',['EmbeddedFiles','EF','AF']],
 ['Links and remote actions','Enlaces y acciones remotas',['URI','GoToR','Launch','SubmitForm']],
 ['Scripts','Scripts',['JS','JavaScript']],['Automatic actions','Acciones automáticas',['AA','OpenAction']],
 ['Layers','Capas',['OCProperties','OCG']],['Forms','Formularios',['AcroForm','XFA']],
 ['Signatures','Firmas',['Sig']],['Annotations','Anotaciones',['Annots']]
]
async function inspect(src:Source):Promise<string[]>{
 const {PDFDocument,PDFDict,PDFName,PDFArray,PDFStream}=PDFLib
 const doc=await PDFDocument.load(src.data.slice(),{updateMetadata:false})
 const found=new Set<string>(),seen=new Set<PDFObject>()
 function scan(obj:PDFObject|undefined){
  if(!obj||seen.has(obj))return
  seen.add(obj)
  if(obj instanceof PDFName)found.add(obj.decodeText())
  else if(obj instanceof PDFDict)for(const [k,v] of obj.entries()){scan(k);scan(v)}
  else if(obj instanceof PDFArray)obj.asArray().forEach(scan)
  else if(obj instanceof PDFStream)scan(obj.dict)
 }
 for(const [,obj] of doc.context.enumerateIndirectObjects())scan(obj)
 const facts:[string,string|undefined][]=[[t('Title','Título'),doc.getTitle()],[t('Author','Autor'),doc.getAuthor()],[t('Creator','Creador'),doc.getCreator()],[t('Producer','Productor'),doc.getProducer()]]
 return [...facts.flatMap(([name,value])=>value?[name+' · '+value.slice(0,250)]:[]),...signs.flatMap(([en,sp,flags])=>flags.some(f=>found.has(f))?['◆ '+t(en,sp)]:[])]
}
export const inspectSources=()=>show(t('Document inspector','Inspector del documento'),<Inspector/>)
function Inspector(){
 const {pages,sources,title}=useStore(),live=useLive(),used=[...new Set(pages.map(p=>p.src))]
 const [reports,setReports]=useState<string[][]>([]),[scan,setScan]=useState(''),[scanning,setScanning]=useState(false)
 useEffect(()=>{
  async function run(){
   for(const i of used){
    const lines=await inspect(sources[i]).catch(()=>[t('Incomplete inspection','Inspección incompleta')])
    if(!live())return
    setReports(old=>[...old,lines])
   }
  }
  void run()
 },[])
 async function checkInvisible(){
  setScanning(true)
  const flags:number[]=[]
  try{
   const {pdf}=await engine()
   for(const [index,p] of pages.entries()){
    if(!live())return
    setScan(t('Checking page ','Revisando página ')+(index+1))
    const ops=await (await sources[p.src].doc.getPage(p.num)).getOperatorList()
    if(ops.fnArray.some((fn,i)=>fn===pdf.OPS.setTextRenderingMode&&[3,7].includes(Number(ops.argsArray[i][0]))))flags.push(index+1)
   }
   setScan(t('Invisible mode · pages ','Modo invisible · páginas ')+(flags.join(', ')||'—'))
  }catch{setScan(t('Incomplete inspection','Inspección incompleta'))}
 }
 const finished=reports.length===used.length
 return <>
  <small>{finished?t('Source file indicators only. Invisible modes can indicate OCR. Other hidden content may go undetected.','Solo indicios en archivos de origen. Los modos invisibles pueden indicar OCR. Otro contenido oculto puede pasar inadvertido.'):t('Checking complete source files…','Revisando archivos de origen completos…')}</small>
  <div className="reviewList">{used.slice(0,reports.length+1).map((id,i)=><div key={id}><strong>{sources[id].name}</strong>{reports[i]?.map((line,j)=><div key={j}>{line}</div>)}</div>)}</div>
  {finished&&<>
   <Button disabled={scanning} onClick={()=>void checkInvisible()}>{scan||t('Check invisible text modes','Comprobar modos de texto invisible')}</Button>
   <Option className="primary" onClick={()=>exportChoice({flatten:true,name:title+'-copy',imageOnly:true})}>{t('Review image export','Revisar exportación en imágenes')}</Option>
   <Option onClick={findRedactions}>{t('Find and redact','Buscar y censurar')}</Option>
   <Cancel/>
  </>}
 </>
}

interface Match{page:number;text:string;items:PositionedText[];on:boolean}
type Kind='text'|'email'|'number'
export const findRedactions=()=>show(t('Find and redact','Buscar y censurar'),<FindRedactions/>)
/** Joins neighbouring pieces of text on the same line. */
function segments(items:PositionedText[]){
 const groups:PositionedText[][]=[]
 let prev:PositionedText|undefined
 for(const item of items){
  if(!prev||prev.end||Math.abs(item.y-prev.y)>2||Math.abs(item.x-prev.x-prev.dx)>prev.height)groups.push([])
  groups.at(-1)!.push(item);prev=item
 }
 return groups
}
function FindRedactions(){
 const {pages,sources}=useStore(),live=useLive(),field=useRef<HTMLInputElement>(null)
 const [kind,setKind]=useState<Kind>('text'),[query,setQuery]=useState(''),[range,setRange]=useState('1-'+pages.length)
 const [matches,setMatches]=useState<Match[]>([]),[status,setStatus]=useState(''),[busy,setBusy]=useState(false)
 const clear=()=>{setMatches([]);setStatus('')}
 const edit=(fn:(v:string)=>void)=>(v:string)=>{clear();fn(v)}
 async function run(){
  clear()
  const needle=query.trim().toLowerCase()
  if(kind==='text'&&!needle)return field.current?.focus()
  const hit=(text:string)=>kind==='email'?/[^\s@]+@[^\s@]+\.[^\s@]+/.test(text):kind==='number'?/(?:\d[ -]?){8}/.test(text):text.toLowerCase().includes(needle)
  setBusy(true)
  const found:Match[]=[]
  let skipped=0
  try{
   for(const page of selectedPages(range,pages.length)){
    if(!live())return
    setStatus(t('Page ','Página ')+(page+1))
    const p=pages[page],items=redacted(p)?[]:await positionedText(p,sources[p.src])
    if(!items.length){skipped++;continue}
    for(const group of segments(items)){
     const text=group.map(a=>a.text.trim()).join(' ')
     if(!hit(text))continue
     if(found.length>=500)throw Error()
     found.push({page,text,items:group,on:true})
    }
   }
   if(!live())return
   setMatches(found)
   setStatus(t('Matches · ','Coincidencias · ')+found.length+t(' / Skipped pages · ',' / Páginas omitidas · ')+skipped)
  }catch{clear();setStatus(t('Try a smaller range or a more specific search.','Prueba un intervalo menor o una búsqueda más específica.'))}
  finally{if(live())setBusy(false)}
 }
 function apply(){
  const selected=matches.filter(m=>m.on)
  if(!selected.length)return
  const groups=new Map<number,Mark[]>()
  for(const {page,items} of selected){
   const marks=items.map(({points}):Mark=>({kind:'redact',points,color:'#000000',angle:0,size:1}))
   groups.set(page,[...(groups.get(page)||[]),...marks])
  }
  for(const [i,marks] of groups)if(marks.length+pages[i].marks.length>1000)return failure()
  close()
  change({at:selected[0].page,pages:pages.map((p,i)=>groups.has(i)?{...p,marks:[...p.marks,...groups.get(i)!]}:p)})
  reviewRedactions()
 }
 return <>
  <Select label={t('Look for','Buscar')} disabled={busy} value={kind} onChange={edit(v=>setKind(v as Kind))} options={[['text',t('Text','Texto')],['email',t('Email addresses','Correos electrónicos')],['number',t('Long numbers (8+ digits)','Números largos (8+ dígitos)')]]}/>
  <Field ref={field} label={t('Contains','Contiene')} disabled={busy||kind!=='text'} value={query} onChange={edit(setQuery)}/>
  <Field label={t('Pages','Páginas')} disabled={busy} value={range} onChange={edit(setRange)}/>
  <small>{t('Marks entire matching text segments. Scans, marks and already redacted pages are skipped. Check every page manually.','Marca segmentos completos de texto. Omite escaneos sin texto, marcas y páginas ya censuradas. Revisa cada página manualmente.')}</small>
  <Button className="primary" disabled={busy} onClick={()=>void run()}>{t('Review matches','Revisar coincidencias')}</Button>
  <small>{status}</small>
  <div className="reviewList">{matches.map((m,i)=><Check key={i} label={(m.page+1)+' · '+m.text.slice(0,140)} checked={m.on} onChange={on=>setMatches(matches.with(i,{...m,on}))}/>)}</div>
  {!!matches.length&&<Button onClick={apply}>{t('Mark selected','Marcar selección')}</Button>}
  <Cancel/>
 </>
}
