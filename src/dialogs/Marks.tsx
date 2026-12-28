import {useEffect,useRef,useState,type PointerEvent} from 'react'
import {Button,Field,FilePicker,Row,Select,useLive} from '../components/ui'
import {spanish,t} from '../language'
import type {FieldType,Mark,Point} from '../model'
import {context,decodeImage,newCanvas} from '../paint'
import {changePage,close,failure,getState,pickTool,set,show,useStore,type Mode} from '../store'
import {exportChoice} from './Export'
import {Cancel,Option} from './Messages'

export const modes=():[Mode,string][]=>[['move',t('Read','Leer')],['ink',t('Pen','Pluma')],['highlight',t('Highlight','Resaltar')],['box',t('Rectangle','Rectángulo')],['text',t('Text','Texto')]]
export function kindLabel(kind:Mode){
 const others:[Mode,string][]=[['redact',t('Redaction','Censura')],['image',t('Image','Imagen')],['field',t('Form field','Campo')],['stamp',t('Stamp','Sello')],['signature',t('Signature','Firma')],['watermark',t('Watermark','Marca de agua')]]
 return [...modes(),...others].find(([k])=>k===kind)?.[1]??''
}
export const markLabel=(a:{kind:Mode;label?:string;text?:string})=>a.label||a.text||kindLabel(a.kind)
/** Pointer position inside an element as fractions from 0 to 1. */
export function pointIn(e:PointerEvent<HTMLElement>):Point{
 const r=e.currentTarget.getBoundingClientRect(),clip=(x:number)=>Math.max(0,Math.min(1,x))
 return [clip((e.clientX-r.left)/r.width),clip((e.clientY-r.top)/r.height)]
}

const redactNote=()=><p>{t('Drag across sensitive content with a margin. Export rebuilds all selected pages as unencrypted images with those pixels blacked out. Review every page. Original PDFs, undo, private projects and duplicates can still contain the original information.','Arrastra sobre el contenido sensible dejando un margen. La exportación reconstruye las páginas seleccionadas como imágenes sin cifrar con esos píxeles en negro. Revisa cada página. Los originales, el historial, los proyectos privados y los duplicados pueden conservar la información.')}</p>
export const redact=()=>show(t('Redact areas','Censurar áreas'),<>{redactNote()}<Option className="primary" onClick={()=>pickTool('redact')}>{t('Mark areas','Marcar áreas')}</Option><Cancel/></>)
export const reviewRedactions=()=>show(t('Review marked pages','Revisar páginas marcadas'),<>
 {redactNote()}
 <Option onClick={()=>exportChoice({flatten:true})}>{t('Review image export','Revisar exportación en imágenes')}</Option>
 <Option className="primary">{t('Review on page','Revisar en página')}</Option>
</>)

export const stamp=()=>show(t('Stamp','Sello'),<Stamp/>)
function Stamp(){
 const [text,setText]=useState(getState().stampText)
 function place(){
  const value=text.trim()
  if(value){set({stampText:value});pickTool('stamp',{kind:'stamp',text:value})}
 }
 return <>
  <Field label={t('Stamp text','Texto del sello')} value={text} onChange={setText} maxLength={70}/>
  <Row>{[t('APPROVED','APROBADO'),t('DRAFT','BORRADOR'),t('REVIEWED','REVISADO'),new Date().toLocaleDateString(spanish()?'es-MX':'en-GB')].map(s=><Button key={s} onClick={()=>setText(s)}>{s}</Button>)}</Row>
  <Option className="primary" onClick={place}>{t('Place stamp','Colocar sello')}</Option>
  <Cancel/>
 </>
}

export const sign=()=>show(t('Draw signature','Dibujar firma'),<Signature/>)
function Signature(){
 const [strokes,setStrokes]=useState<Point[][]>(()=>getState().signature||[]),pad=useRef<HTMLCanvasElement>(null),drawing=useRef(false)
 useEffect(()=>{
  const ctx=context(pad.current!)
  ctx.clearRect(0,0,660,220)
  ctx.strokeStyle='#1d3963';ctx.lineWidth=4;ctx.lineCap=ctx.lineJoin='round'
  for(const s of strokes){
   ctx.beginPath()
   for(const [x,y] of s)ctx.lineTo(x*660,y*220)
   ctx.stroke()
  }
 },[strokes])
 return <>
  <small>{t('A drawn signature is a visible mark, not a digital certificate. Anyone with a copy can reproduce it.','La firma dibujada es una marca visible, no un certificado digital. Quien tenga una copia puede reproducirla.')}</small>
  <canvas ref={pad} className="pad" width={660} height={220}
   onPointerDown={e=>{
    if(drawing.current||strokes.length>=100)return
    e.currentTarget.setPointerCapture(e.pointerId);drawing.current=true
    const p=pointIn(e);setStrokes(old=>[...old,[p]])
   }}
   onPointerMove={e=>{
    if(!drawing.current)return
    const p=pointIn(e);setStrokes(old=>old.at(-1)!.length<2000?[...old.slice(0,-1),[...old.at(-1)!,p]]:old)
   }}
   onLostPointerCapture={()=>{drawing.current=false}}/>
  <Button onClick={()=>{set({signature:null});setStrokes([])}}>{t('Clear','Limpiar')}</Button>
  <Option className="primary" onClick={()=>{
   if(!strokes.some(s=>s.length>1))return
   set({signature:strokes});pickTool('signature',{kind:'signature',strokes})
  }}>{t('Place signature','Colocar firma')}</Option>
  <Cancel/>
 </>
}

export const addImage=()=>show(t('Insert picture','Insertar imagen'),<InsertPicture/>)
const pictureTypes=['image/png','image/jpeg','image/webp']
function InsertPicture(){
 const live=useLive()
 async function load(file:File){
  try{
   if(file.size>16000000||!pictureTypes.includes(file.type))throw Error()
   const img=await createImageBitmap(file),k=Math.min(1,1600/Math.max(img.width,img.height))
   const c=newCanvas(Math.max(1,Math.round(img.width*k)),Math.max(1,Math.round(img.height*k)))
   context(c).drawImage(img,0,0,c.width,c.height);img.close()
   const data=c.toDataURL()
   if(data.length>8000000)throw Error()
   await decodeImage(data)
   if(live()){close();pickTool('image',{kind:'image',data,ratio:c.height/c.width})}
  }catch{if(live())failure()}
 }
 return <><FilePicker label={t('Local PNG, JPG or WebP','PNG, JPG o WebP local')} accept={pictureTypes.join()} onFile={file=>void load(file)}/><Cancel/></>
}

export const editMark=(page:number,index:number)=>show(t('Edit mark','Editar marca'),<EditMark page={page} index={index}/>)
function EditMark({page,index}:{page:number;index:number}){
 const mark=getState().pages[page].marks[index]
 const [text,setText]=useState(mark.kind==='text'||mark.kind==='stamp'?mark.text:null)
 const [left,setLeft]=useState(String(+(mark.points[0][0]*100).toFixed(2))),[top,setTop]=useState(String(+(mark.points[0][1]*100).toFixed(2)))
 const [size,setSize]=useState(String(mark.size)),[color,setColor]=useState(mark.color)
 function apply(){
  const within=(v:string,min:number,max:number)=>v!==''&&+v>=min&&+v<=max
  if(!within(left,0,100)||!within(top,0,100)||!within(size,1,80))return show(t('Position 0–100, size 1–80','Posición 0–100, tamaño 1–80'),<Cancel/>)
  changePage(page,p=>({...p,marks:p.marks.map((a,i):Mark=>{
   if(i!==index)return a
   const next:Mark={...a,points:[[+left/100,+top/100]],size:+size,color}
   return (next.kind==='text'||next.kind==='stamp')&&text?.trim()?{...next,text:text.trim()}:next
  })}))
 }
 return <>
  {text!==null&&<textarea value={text} maxLength={2000} onChange={e=>setText(e.target.value)}/>}
  <Field label={t('Left %','Izquierda %')} type="number" value={left} onChange={setLeft}/>
  <Field label={t('Top %','Arriba %')} type="number" value={top} onChange={setTop}/>
  <Field label={t('Size','Tamaño')} type="number" value={size} onChange={setSize}/>
  <Field label={t('Colour','Color')} type="color" value={color} onChange={setColor}/>
  <Option className="primary" onClick={apply}>{t('Apply','Aplicar')}</Option>
  <Cancel/>
 </>
}
export function NewText({apply}:{apply:(text:string)=>void}){
 const [text,setText]=useState(''),field=useRef<HTMLTextAreaElement>(null)
 useEffect(()=>field.current?.focus(),[])
 return <>
  <textarea ref={field} value={text} maxLength={2000} onChange={e=>setText(e.target.value)}/>
  <Option className="primary" onClick={()=>{if(text.trim())apply(text)}}>{t('Apply','Aplicar')}</Option>
  <Cancel/>
 </>
}

export const newField=()=>show(t('Create form field','Crear campo de formulario'),<NewField/>)
function NewField(){
 const {pages}=useStore(),[label,setLabel]=useState(''),[type,setType]=useState<FieldType>('text'),name=label.trim()
 return <>
  <Field label={t('Field name','Nombre del campo')} value={label} onChange={setLabel} maxLength={80}/>
  <Select label={t('Field type','Tipo de campo')} value={type} onChange={v=>setType(v as FieldType)} options={[['text',t('Text','Texto')],['check',t('Checkbox','Casilla')]]}/>
  <small>{t('Drag to size the field on an upright page. Use original-content export to create the interactive PDF. Reopen it to fill in the fields.','Arrastra para definir el tamaño en una página sin girar. Exporta con contenido original para crear un PDF interactivo. Vuelve a abrirlo para rellenar los campos.')}</small>
  <Option className="primary" disabled={!name||name.includes('.')||pages.some(p=>p.marks.some(a=>a.kind==='field'&&a.label===name))} onClick={()=>pickTool('field',{kind:'field',label:name,type})}>{t('Draw field','Dibujar campo')}</Option>
  <Cancel/>
 </>
}
