import {useEffect,useRef,useState,type PointerEvent} from 'react'
import {Button,Check,Field,Row,Select,useLive} from '../components/ui'
import {output,pageText,renderPage} from '../documents'
import {t} from '../language'
import {markText,redacted,tryPages} from '../model'
import {context,newCanvas,release,toBlob} from '../paint'
import {close,failure,getState,show,useStore} from '../store'
import {pointIn} from './Marks'
import {Cancel,Option} from './Messages'
import {recognizeText} from './Scan'
import {extractTable} from './Table'

type Target='html'|'pshow'|'pthought'
interface Note{heading:string;text:string}
export const officeFiles=()=>show('Penko Office',<>
 <p>{t('Office files are unencrypted. Extracted text can include hidden content. Only rendered images are available for pages marked for redaction. Review before sharing.','Los archivos de Office no se cifran. El texto extraído puede incluir contenido oculto. Las páginas marcadas para censura solo se exportan como imágenes. Revisa antes de compartir.')}</p>
 <small>{t('Download a file, then open it in the matching app.','Descarga un archivo y ábrelo en la aplicación correspondiente.')}</small>
 <Option onClick={()=>officeRange('html')}>{t('Writer · Editable text','Writer · Texto editable')}</Option>
 <Option onClick={extractTable}>{t('Calc · Table to CSV','Calc · Tabla a CSV')}</Option>
 <Option onClick={()=>officeRange('pshow')}>{t('Show · Slides from pages','Show · Diapositivas por página')}</Option>
 <Option onClick={()=>show('Penko Paint',<PaintCrop/>)}>{t('Paint · Page or crop','Paint · Página o recorte')}</Option>
 <Option onClick={()=>officeRange('pthought')}>{t('Thought · Notebook','Thought · Cuaderno')}</Option>
 <Cancel/>
</>)
const officeRange=(target:Target)=>show('Penko '+{html:'Writer',pshow:'Show',pthought:'Thought'}[target],<OfficeRange target={target}/>)

function OfficeRange({target}:{target:Target}){
 const {pages,sources,at,title}=useStore(),live=useLive(),deck=target==='pshow'
 const [name,setName]=useState(title),[range,setRange]=useState('1-'+pages.length),[status,setStatus]=useState(''),[busy,setBusy]=useState(false)
 async function slides(ids:number[],label:string){
  const deckSlides:object[]=[],assets:string[]=[]
  let size=0
  for(const i of ids){
   if(!live())return
   const p=pages[i],heading=t('Page ','Página ')+(i+1)
   setStatus(heading)
   const {c,w,h}=await renderPage(p,sources[p.src],3,{maxSide:2400})
   if(!live())return
   const scale=Math.min(1200/w,675/h),width=w*scale,height=h*scale
   const image=c.toDataURL('image/jpeg',.94)
   release(c)
   size+=image.length
   if(size>78000000||Math.min(width,height)<1||image==='data:,')throw Error()
   deckSlides.push({bg:'#ffffff',transition:'none',notes:'',items:[{
    kind:'image',x:(1200-width)/2,y:(675-height)/2,w:width,h:height,
    color:'#242424',size:44,bold:false,text:assets.length,alt:heading
   }]})
   assets.push(image)
  }
  output(new Blob([JSON.stringify({format:'present1',name:label,slides:deckSlides,assets})]),target,label)
  close()
 }
 async function notes(ids:number[],label:string){
  const list:Note[]=[]
  let size=0
  for(const i of ids){
   if(!live())return
   const p=pages[i],heading=t('Page ','Página ')+(i+1)
   setStatus(heading)
   const text=[await pageText(p,sources[p.src]),...p.marks.map(markText)].filter(Boolean).join('\n\n')
   size+=text.length
   if(size>16000000||text.length>1000000)throw Error()
   list.push({heading,text})
  }
  if(live())reviewOfficeText(list,label,target==='html')
 }
 async function start(){
  const ids=tryPages(range,pages.length)
  if(!ids)return setStatus(t('Check the page range.','Revisa el intervalo.'))
  if(ids.length>500)return setStatus(t('Select up to 500 pages.','Selecciona hasta 500 páginas.'))
  if(!deck&&ids.some(i=>redacted(pages[i])))return setStatus(t('Exclude pages marked for redaction.','Excluye las páginas marcadas para censura.'))
  const label=(name.trim()||title).slice(0,120)
  setBusy(true)
  try{await (deck?slides:notes)(ids,label)}catch{if(live())failure()}
 }
 return <>
  <Field label={t('File name','Nombre del archivo')} disabled={busy} value={name} onChange={setName} maxLength={120}/>
  <Field label={t('Pages','Páginas')} disabled={busy} value={range} onChange={setRange}/>
  <Row>
   <Button disabled={busy} onClick={()=>setRange(String(at+1))}>{t('Current','Actual')}</Button>
   <Button disabled={busy} onClick={()=>setRange('1-'+pages.length)}>{t('All','Todas')}</Button>
  </Row>
  <small>{deck?t('One fitted image per slide. Slide text stays inside the image.','Una imagen ajustada por diapositiva. El texto queda dentro de la imagen.'):t('Review extracted text by page. Columns may be out of order. For scans, use Read a scan first.','Revisa el texto por página. Las columnas pueden quedar desordenadas. Para escaneos, usa primero Leer un escaneo.')}</small>
  <small>{status}</small>
  <Button className="primary" disabled={busy} onClick={()=>void start()}>{deck?t('Download slides','Descargar diapositivas'):t('Review text','Revisar texto')}</Button>
  <Cancel/>
 </>
}

export const reviewOfficeText=(notes:Note[],label:string,writer:boolean)=>show(writer?'Penko Writer':'Penko Thought',<OfficeText initial={notes} label={label} writer={writer}/>)
function writerFile(notes:Note[],label:string,headings:boolean){
 const root=document.createElement('article'),title=document.createElement('title')
 const add=(tag:string,text:string)=>{const n=document.createElement(tag);n.textContent=text;root.append(n)}
 title.textContent=label
 for(const note of notes){
  if(headings)add('h2',note.heading)
  for(const line of note.text.split('\n'))add('p',line)
 }
 return new Blob(['<!doctype html><html><head><meta charset="utf-8">',title.outerHTML,'</head><body>',root.innerHTML,'</body></html>'],{type:'text/html;charset=utf-8'})
}
function OfficeText({initial,label,writer}:{initial:Note[];label:string;writer:boolean}){
 const [notes,setNotes]=useState(initial),[at,setAt]=useState(0),[headings,setHeadings]=useState(true)
 const empty=notes.filter(n=>!n.text.trim()).length
 function save(){
  let file:Blob
  if(writer)file=writerFile(notes,label,headings)
  else{
   const raw=JSON.stringify({format:'thought1',id:crypto.randomUUID(),title:label,pages:notes.map(n=>({
    id:crypto.randomUUID(),title:n.heading,kind:'note',section:'',body:n.text,links:[],items:[],edges:[],ink:[],sources:[label+' · '+n.heading]
   }))})
   if(raw.length>20000000)return failure()
   file=new Blob([raw])
  }
  output(file,writer?'html':'pthought',label);close()
 }
 return <>
  <Select label={t('Page','Página')} value={String(at)} onChange={v=>setAt(Number(v))} options={notes.map((n,i)=>[String(i),n.heading])}/>
  <textarea rows={10} maxLength={1000000} aria-label={t('Page text','Texto de la página')} value={notes[at].text} onChange={e=>setNotes(notes.with(at,{...notes[at],text:e.target.value}))}/>
  <Check label={t('Include page headings','Incluir títulos de página')} hidden={!writer} checked={headings} onChange={setHeadings}/>
  <small>{t('Blank pages · ','Páginas vacías · ')+empty}</small>
  <Button className="primary" disabled={empty===notes.length} onClick={save}>{writer?t('Download HTML','Descargar HTML'):t('Download notebook','Descargar cuaderno')}</Button>
  <Option onClick={recognizeText}>{t('Read a scan','Leer un escaneo')}</Option>
  <Cancel/>
 </>
}

type Rect=[x:number,y:number,w:number,h:number]
function PaintCrop(){
 const live=useLive(),preview=useRef<HTMLCanvasElement>(null),start=useRef<[number,number]|null>(null)
 const [target]=useState(()=>{const {pages,at,sources,title}=getState();return {page:pages[at],source:sources[pages[at].src],name:title+'-'+(at+1)}})
 const [image,setImage]=useState<HTMLCanvasElement|null>(null),[rect,setRect]=useState<Rect>([0,0,1,1])
 useEffect(()=>{
  renderPage(target.page,target.source,3,{maxSide:4096}).then(({c})=>{if(live()){setImage(c);setRect([0,0,c.width,c.height])}}).catch(()=>{if(live())failure()})
 },[live,target])
 const scale=image?Math.min(1,1000/image.width,1100/image.height):1
 const width=image?Math.max(1,Math.round(image.width*scale)):300,height=image?Math.max(1,Math.round(image.height*scale)):150
 useEffect(()=>{
  if(!image)return
  const ctx=context(preview.current!),[x,y,w,h]=rect
  ctx.drawImage(image,0,0,width,height)
  ctx.fillStyle='#0008'
  ctx.beginPath();ctx.rect(0,0,width,height)
  ctx.rect(x*scale,y*scale,w*scale,h*scale);ctx.fill('evenodd')
 },[image,rect,scale,width,height])
 function point(e:PointerEvent<HTMLElement>):[number,number]{
  const [x,y]=pointIn(e)
  return [Math.round(x*image!.width),Math.round(y*image!.height)]
 }
 async function save(){
  const [x,y,w,h]=rect,out=newCanvas(w,h)
  context(out).drawImage(image!,x,y,w,h,0,0,w,h)
  try{
   const file=await toBlob(out)
   if(live()){output(file,'png',target.name);close()}
  }catch{if(live())failure()}
 }
 return <>
  <small>{t('Drag to crop or keep the whole page.','Arrastra para recortar o conserva la página completa.')}</small>
  <canvas ref={preview} className="officeCrop" width={width} height={height}
   onPointerDown={e=>{if(image){e.currentTarget.setPointerCapture(e.pointerId);start.current=point(e)}}}
   onPointerMove={e=>{
    if(!start.current)return
    const [x,y]=point(e),[a,b]=start.current
    if(a!==x&&b!==y)setRect([Math.min(x,a),Math.min(y,b),Math.abs(a-x),Math.abs(b-y)])
   }}
   onLostPointerCapture={()=>{start.current=null}}/>
  <small>{image&&rect[2]+' × '+rect[3]+' px'}</small>
  {image&&<>
   <Button onClick={()=>setRect([0,0,image.width,image.height])}>{t('Whole page','Página completa')}</Button>
   <Button className="primary" onClick={()=>void save()}>{t('Download PNG','Descargar PNG')}</Button>
   <Cancel/>
  </>}
 </>
}
