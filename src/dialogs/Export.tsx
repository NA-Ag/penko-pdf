import {useEffect,useRef,useState} from 'react'
import {protect} from '../protect'
import {fileSize} from '../actions'
import {Button,Field,Row,Select,useLive} from '../components/ui'
import {output,renderPage} from '../documents'
import {t} from '../language'
import {tryPages} from '../model'
import {addSearchLayer,nativeCopy,type Word} from '../native'
import {release,toBlob} from '../paint'
import {openMenu} from '../private/workspace'
import {close,closeSides,failure,getState,hasRedactions,show,useStore} from '../store'
import {Cancel,Option} from './Messages'

type Format='native'|'pdf'
interface Settings{range?:string;flatten?:boolean;name?:string;quality?:number;imageOnly?:boolean;small?:boolean;focus?:'password'}
export function exportChoice(settings:Settings={}){
 closeSides()
 if(getState().pages.length)show(t('Export a copy','Exportar una copia'),<ExportChoice {...settings}/>)
}
function ExportChoice({range:initial,flatten,name:filename,quality:resolution=2,imageOnly=false,small:smaller=false,focus}:Settings){
 const {pages,at,title}=useStore(),total=pages.length,masked=hasRedactions()
 const [name,setName]=useState(filename??title),[range,setRange]=useState(initial||(total===1?'1':'1-'+total))
 const [format,setFormat]=useState<Format>(flatten||masked?'pdf':'native'),[quality,setQuality]=useState(String(resolution))
 const [small,setSmall]=useState(smaller),[password,setPassword]=useState(''),secret=useRef<HTMLInputElement>(null)
 useEffect(()=>{if(focus)secret.current?.focus()},[])
 const ids=tryPages(range,total),numbers=pages.map((_,n)=>n+1)
 const label=name.trim()||title
 const run=(preview:boolean)=>{if(ids)startExport({ids,quality:Number(quality),format,name:label,preview,imageOnly,small:small&&format==='native',password})}
 async function picture(){
  close()
  try{
   const {c}=await renderPage(pages[at],getState().sources[pages[at].src],Number(quality))
   output(await toBlob(c),'png',label)
  }catch{failure()}
 }
 return <>
  <Field label={t('File name','Nombre del archivo')} value={name} onChange={setName} maxLength={120}/>
  <Field label={t('Pages','Páginas')} value={range} onChange={setRange} maxLength={5000}/>
  <Row>{[[t('All','Todas'),'1-'+total],[t('Current','Actual'),String(at+1)],[t('Odd','Impares'),numbers.filter(n=>n%2).join(',')],[t('Even','Pares'),numbers.filter(n=>!(n%2)).join(',')]].map(([text,value])=>
   <Button key={text} disabled={!value} onClick={()=>setRange(value)}>{text}</Button>)}</Row>
  <small>{ids?t('Selected pages · ','Páginas seleccionadas · ')+ids.length:t('Check the range, e.g. 1, 3-5.','Revisa el intervalo, por ejemplo 1, 3-5.')}</small>
  <Select label={t('PDF output','Tipo de PDF')} value={format} onChange={v=>setFormat(v as Format)} disabled={imageOnly||masked}
   options={[['native',t('Keep original text and graphics','Conservar texto y gráficos originales')],['pdf',t('Flatten to images','Convertir en imágenes')]]}/>
  {masked&&<strong>{t('Redactions marked. Only image export is available. Check every page for unmarked copies of sensitive information.','Hay censuras. Solo se permite exportar imágenes. Comprueba que no queden copias visibles de la información sensible.')}</strong>}
  <div className="exportNote">{format==='native'
   ?t('Text, drawings, web links and bookmarks are kept, including hidden text. Notes and filled fields become part of the page. Files with layers may need images.','Se conservan el texto, los dibujos, los enlaces web y los marcadores, incluido el texto oculto. Las notas y los campos rellenados pasan a formar parte de la página. Los archivos con capas pueden necesitar imágenes.')
   :t('Only what you see is kept, as pictures. Text search, links and form fields are lost. Small pictures can blur fine print.','Solo se conserva lo que ves, como imágenes. Se pierden la búsqueda, los enlaces y los campos. Las imágenes pequeñas pueden difuminar la letra pequeña.')}</div>
  {format==='native'&&<label className="check"><input type="checkbox" checked={small} onChange={e=>setSmall(e.target.checked)}/>{t('Smaller pictures, for a smaller file','Imágenes más pequeñas, para un archivo más ligero')}</label>}
  <Select label={t('Image quality','Calidad de imagen')} hidden={format==='native'} value={quality} onChange={setQuality}
   options={([[t('Small','Pequeño'),96],[t('Balanced','Equilibrado'),144],[t('Print','Impresión'),216]] as [string,number][]).map(([text,n])=>[String(n/72),text+' · '+n+' dpi'])}/>
  <Field ref={secret} label={t('Password to open it (optional)','Contraseña para abrirlo (opcional)')} type="password" autoComplete="new-password" value={password} onChange={setPassword} maxLength={100}/>
  <small>{password?t('Anyone who opens the PDF will need this password. It cannot be recovered.','Quien abra el PDF necesitará esta contraseña. No se puede recuperar.'):t('Without a password, anyone can open the copy. Covering text does not remove it: use Redact areas. Digital signatures are not kept.','Sin contraseña, cualquiera puede abrir la copia. Cubrir texto no lo elimina: usa Censurar áreas. No se conservan las firmas digitales.')}</small>
  <Row>
   <Button className="primary" disabled={!ids} onClick={()=>run(false)}>{t('Export PDF','Exportar PDF')}</Button>
   <Button disabled={!ids} onClick={()=>run(true)}>{t('Check size','Comprobar tamaño')}</Button>
  </Row>
  <Button onClick={()=>void picture()}>{t('Current page · PNG','Página actual · PNG')}</Button>
  <Option onClick={openMenu}>{t('Private workspace','Espacio privado')}</Option>
  <Cancel/>
 </>
}

export interface ExportJob{ids:number[];quality:number;format:Format;name:string;preview?:boolean;imageOnly?:boolean;layers?:Map<number,Word[]>;small?:boolean;password?:string}
export const startExport=(job:ExportJob)=>show(t('Preparing export','Preparando exportación'),<Exporting job={job}/>)

async function imagePdf({ids,quality,layers}:ExportJob,step:()=>void,live:()=>boolean){
 const {pages,sources}=getState()
 let pdf:JsPDF|undefined,total=0
 for(const [done,id] of ids.entries()){
  if(!live())return
  const {c,w,h}=await renderPage(pages[id],sources[pages[id].src],quality)
  if(!live())return
  const orientation=w>h?'landscape':'portrait'
  if(!pdf)pdf=new jspdf.jsPDF({unit:'pt',format:[w,h],orientation,compress:true})
  else pdf.addPage([w,h],orientation)
  const image=c.toDataURL('image/jpeg',quality<1.5?.72:quality<3?.88:.95)
  total+=image.length
  if(total>150000000)throw Error()
  pdf.addImage(image,'JPEG',0,0,w,h,String(done))
  if(layers){
   if(hasRedactions())throw Error()
   addSearchLayer(pdf,layers.get(id)||[],w,h)
  }
  release(c);step()
  await new Promise(r=>setTimeout(r,0))
 }
 return live()?pdf?.output('blob'):undefined
}
function Exporting({job}:{job:ExportJob}){
 const [done,setDone]=useState(0),live=useLive()
 useEffect(()=>{
  const {ids,format,name,quality,preview,imageOnly,small,password}=job,{pages,sources}=getState(),step=()=>setDone(n=>n+1)
  const range=ids.map(n=>n+1).join(',')
  async function run(){
   try{
    let blob=format==='native'?await nativeCopy(ids.map(i=>pages[i]),sources,step,live,small):await imagePdf(job,step,live)
    if(blob&&password)blob=new Blob([await protect(new Uint8Array(await blob.arrayBuffer()),password)],{type:'application/pdf'})
    if(!blob||!live())return
    const finished=blob
    if(!preview){output(blob,'pdf',name);close();return}
    const size=[...new Set(ids.map(n=>pages[n].src))].reduce((n,k)=>n+sources[k].data.length,0)
    show(t('Actual export size','Tamaño real de exportación'),<>
     <h3>{fileSize(blob.size)}</h3>
     <p>{t('Complete source files · ','Archivos de origen completos · ')+fileSize(size)}</p>
     <Option className="primary" onClick={()=>output(finished,'pdf',name)}>{t('Download PDF','Descargar PDF')}</Option>
     <Option onClick={()=>exportChoice({range,flatten:format==='pdf',name,quality,imageOnly,small})}>{t('Change settings','Cambiar ajustes')}</Option>
     <Cancel/>
    </>)
   }catch{
    if(!live())return
    if(format!=='native')return failure()
    show(t('Cannot preserve these pages','No se pueden conservar estas páginas'),<>
     <p>{t('This file may use forms, annotations, layers, encryption or unsupported PDF features. No file was exported. Check the visible pages before saving an image copy.','Este archivo puede incluir formularios, anotaciones, capas, cifrado o funciones no compatibles. No se exportó nada. Revisa las páginas visibles antes de guardar una copia en imágenes.')}</p>
     <Option onClick={()=>exportChoice({range,flatten:true,name,quality})}>{t('Review image export','Revisar exportación en imágenes')}</Option>
     <Cancel/>
    </>)
   }
  }
  void run()
 },[job,live])
 return <><progress max={job.ids.length} value={done}/><Cancel/></>
}
