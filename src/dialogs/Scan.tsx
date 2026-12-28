import {useEffect,useRef,useState} from 'react'
import {ocrModels,ocrWorker} from 'virtual:engines'
import {Button,Field,Row,Select,useLive} from '../components/ui'
import {output,renderPage} from '../documents'
import {spanish,t} from '../language'
import {redacted,selectedPages} from '../model'
import type {Word} from '../native'
import {release} from '../paint'
import {hasRedactions,show,useStore} from '../store'
import {startExport} from './Export'
import {Close} from './Messages'
import {reviewOfficeText} from './Office'

type Language='eng'|'spa'|'both'
interface Line{page:number;start:number;count:number}
interface Recognition{layers:Map<number,Word[]>;layout:Line[]}
export const recognizeText=()=>show(t('Read a scan','Leer un escaneo'),<Scan/>)

async function startWorker(language:Language){
 const url=URL.createObjectURL(new Blob([ocrWorker],{type:'text/javascript'}))
 try{
  const codes:('eng'|'spa')[]=language==='both'?['eng','spa']:[language]
  const langs=codes.map(code=>({code,data:Uint8Array.from(atob(ocrModels[code]),x=>x.charCodeAt(0))}))
  return await Tesseract.createWorker(langs,1,{workerPath:url,workerBlobURL:false,cacheMethod:'none',errorHandler:()=>{}})
 }finally{URL.revokeObjectURL(url)}
}
const textLines=(text:string)=>text.split('\n').filter(line=>line.trim())
/** Puts corrected words back in their places, or returns nothing if the counts differ. */
function correctedLayers({layers,layout}:Recognition,lines:string[]){
 const next=new Map([...layers].map(([n,words])=>[n,[...words]]))
 for(const [i,line] of lines.entries()){
  const {page,start,count}=layout[i],words=line.trim().split(/\s+/)
  if(words.length!==count)return null
  words.forEach((word,j)=>{const [,...place]=next.get(page)![start+j];next.get(page)![start+j]=[word,...place]})
 }
 return next
}
function Scan(){
 const {pages,sources,at,title}=useStore(),live=useLive(),worker=useRef<OcrWorker|null>(null)
 const [language,setLanguage]=useState<Language>(spanish()?'spa':'eng'),[range,setRange]=useState(String(at+1))
 const [text,setText]=useState(''),[result,setResult]=useState<Recognition|null>(null),[seen,setSeen]=useState(false)
 const [status,setStatus]=useState(''),[busy,setBusy]=useState(false)
 const stop=()=>{void worker.current?.terminate();worker.current=null}
 useEffect(()=>stop,[])
 const lines=textLines(text),aligned=!!result&&lines.length>0&&lines.length===result.layout.length
 const layers=aligned?correctedLayers(result,lines):null,searchable=!!layers&&!hasRedactions()
 async function run(){
  setResult(null);setSeen(false);setText('')
  const next:Recognition={layers:new Map(),layout:[]}
  let output=''
  try{
   const ids=selectedPages(range,pages.length)
   if(ids.length>25)throw Error()
   setBusy(true);setStatus(t('Loading recognition engine…','Cargando reconocimiento…'))
   const instance=await startWorker(language)
   if(!live()){void instance.terminate();return}
   worker.current=instance
   for(const n of ids){
    setStatus(t('Reading page ','Leyendo página ')+(n+1))
    const {c}=await renderPage(pages[n],sources[pages[n].src],3,{maxSide:3200})
    if(!live())return
    const {data}=await instance.recognize(c,{},{text:true,blocks:true})
    const words:Word[]=[],found:string[]=[]
    for(const line of (data.blocks||[]).flatMap(b=>b.paragraphs).flatMap(p=>p.lines)){
     const start=words.length
     for(const {text:word,bbox:{x0,y0,x1,y1}} of line.words)if(x1>x0&&y1>y0)words.push([word,x0/c.width,y1/c.height,(x1-x0)/c.width,(y1-y0)/c.height])
     if(words.length>start){
      next.layout.push({page:n,start,count:words.length-start})
      found.push(words.slice(start).map(w=>w[0]).join(' '))
     }
    }
    next.layers.set(n,words)
    release(c)
    if(!live())return
    if(found.length)output+=(output?'\n\n':'')+found.join('\n')
    setText(output);setSeen(true)
   }
   setResult(next)
   setStatus(output?t('Check the text below.','Revisa el texto.'):t('No text detected.','No se detectó texto.'))
  }catch{if(live())setStatus(t('Check the page range and try again.','Revisa las páginas e inténtalo de nuevo.'))}
  finally{stop();if(live())setBusy(false)}
 }
 function edit(value:string){
  setText(value)
  const edited=textLines(value),ok=result&&edited.length&&edited.length===result.layout.length&&!hasRedactions()&&correctedLayers(result,edited)
  setStatus(ok?t('Search text updated.','Texto de búsqueda actualizado.'):t('Searchable export unavailable. Check line and word counts.','Exportación con búsqueda no disponible. Revisa el número de líneas y palabras.'))
 }
 function office(writer:boolean){
  if(!result)return
  reviewOfficeText([...result.layers.keys()].map(n=>({heading:t('Page ','Página ')+(n+1),text:result.layout.flatMap((l,i)=>l.page===n?[lines[i]]:[]).join('\n')})),title,writer)
 }
 const shareable=aligned&&![...result.layers.keys()].some(n=>redacted(pages[n]))
 return <>
  <Select label={t('Text language','Idioma del texto')} disabled={busy} value={language} onChange={v=>{setLanguage(v as Language);setResult(null)}} options={[['eng','English'],['spa','Español'],['both','English + Español']]}/>
  <Field label={t('Pages · up to 25','Páginas · hasta 25')} disabled={busy} value={range} onChange={v=>{setRange(v);setResult(null)}}/>
  <small>{t('Recognition runs locally. Review errors before using the text. Text downloads are unencrypted.','El reconocimiento es local. Revisa posibles errores antes de usar el texto. Las descargas de texto no se cifran.')}</small>
  <small>{status}</small>
  <textarea aria-label={t('Recognized text','Texto reconocido')} rows={9} hidden={!seen} readOnly={busy} value={text} onChange={e=>edit(e.target.value)}/>
  <Button className="primary" disabled={busy} onClick={()=>void run()}>{t('Recognize text','Reconocer texto')}</Button>
  <Button disabled={!result||!lines.length} onClick={()=>output(new Blob([text],{type:'text/plain;charset=utf-8'}),'txt',title)}>{t('Download text','Descargar texto')}</Button>
  <Button disabled={!searchable} onClick={()=>{if(layers)startExport({ids:[...layers.keys()],quality:2,format:'pdf',name:title+'-OCR',layers})}}>{t('Download searchable PDF','Descargar PDF con búsqueda')}</Button>
  <Row>
   <Button disabled={!shareable} onClick={()=>office(true)}>Writer</Button>
   <Button disabled={!shareable} onClick={()=>office(false)}>Thought</Button>
  </Row>
  <small>{hasRedactions()?t('Searchable PDF is unavailable with redactions.','No se permite la búsqueda en PDF con censuras.'):t('The unencrypted PDF keeps the page images. Correct words in place to update invisible search text. Keep the same number of words per line.','El PDF sin cifrar conserva las imágenes. Corrige palabras para actualizar el texto invisible de búsqueda. Mantén el número de palabras por línea.')}</small>
  <small>{t('Writer and Thought files are unencrypted. Keep the same number of lines to preserve page breaks.','Los archivos de Writer y Thought no se cifran. Mantén el número de líneas para conservar los saltos de página.')}</small>
  <Close/>
 </>
}
