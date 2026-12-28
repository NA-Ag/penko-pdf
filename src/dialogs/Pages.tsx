import {useEffect,useRef,useState} from 'react'
import {Button,Field,Row} from '../components/ui'
import {outlineOf} from '../documents'
import {t} from '../language'
import {chapterPages,selectedPages,type OutlineEntry} from '../model'
import {change,changePage,close,getState,go,movePage,show,useStore} from '../store'
import {exportChoice} from './Export'
import {Cancel,Close,Option} from './Messages'

export function organize(){
 if(getState().pages.length)show(t('Organize pages','Organizar páginas'),<Organize/>)
}
function Organize(){
 const {pages,at}=useStore(),[range,setRange]=useState('1-'+pages.length),input=useRef<HTMLInputElement>(null)
 function apply(){
  try{
   const ids=selectedPages(range,pages.length)
   close();change({pages:ids.map(i=>pages[i]),at:0})
  }catch{
   input.current?.setCustomValidity(t('Check page numbers','Revisa los números de página'));input.current?.reportValidity()
  }
 }
 return <>
  <Row>
   <Option disabled={!at} onClick={()=>movePage(-1)}>{t('Move up','Subir')}</Option>
   <Option disabled={at===pages.length-1} onClick={()=>movePage(1)}>{t('Move down','Bajar')}</Option>
  </Row>
  <Option disabled={pages.length>=1000} onClick={()=>change({pages:pages.toSpliced(at+1,0,{...pages[at]}),at:at+1})}>{t('Duplicate page','Duplicar página')}</Option>
  <Option disabled={pages.length<2} onClick={()=>change({pages:pages.toSpliced(at,1),at:Math.min(at,pages.length-2)})}>{t('Remove page','Quitar página')}</Option>
  <Field ref={input} label={t('Keep pages in this order','Conservar páginas en este orden')} value={range} onChange={v=>{input.current?.setCustomValidity('');setRange(v)}}/>
  <small>{t('Example 3, 1-2. Omitted pages are removed from this layout.','Ejemplo 3, 1-2. Se quitarán las páginas omitidas de este diseño.')}</small>
  <Button onClick={apply}>{t('Apply order','Aplicar orden')}</Button>
  <Cancel/>
 </>
}

export const bookmarks=()=>show(t('Bookmarks','Marcadores'),<Bookmarks/>)
function Entry({label,pages,depth=0}:{label:string;pages:number[];depth?:number}){
 if(!pages.length)return null
 return <Row indent={Math.min(depth,4)*9}>
  <Option className="pageBtn" title={label} onClick={()=>go(pages[0]-1)}>{pages[0]+' · '+label}</Option>
  <Button onClick={()=>exportChoice({range:pages.join(',')})}>{t('Export section','Exportar sección')}</Button>
 </Row>
}
function SourceOutline({id}:{id:number}){
 const {pages,sources}=useStore(),src=sources[id],[outline,setOutline]=useState<OutlineEntry[]|'failed'|null>(null)
 useEffect(()=>{
  let current=true
  outlineOf(src).then(o=>{if(current)setOutline(o)},()=>{if(current)setOutline('failed')})
  return()=>{current=false}
 },[src])
 const entries=Array.isArray(outline)?outline.map((b,n)=>({b,nums:chapterPages(pages,id,outline,n)})).filter(e=>e.nums.length):[]
 return <div>
  <h4>{src.name}</h4>
  {entries.map(({b,nums},i)=><Entry key={i} label={b.name} pages={nums} depth={b.depth}/>)}
  {outline==='failed'?<small>{t('Outline unavailable','Índice no disponible')}</small>:outline&&!entries.length&&<small>{t('No embedded bookmarks here.','No hay marcadores integrados aquí.')}</small>}
 </div>
}
function Bookmarks(){
 const {pages,at}=useStore(),page=pages[at],[name,setName]=useState(page.bookmark||'')
 const personal=pages.flatMap((p,i)=>p.bookmark?[{name:p.bookmark,i}]:[])
 return <>
  <Field label={t('Bookmark this page','Marcar esta página')} value={name} onChange={setName} maxLength={120}/>
  <Option onClick={()=>{if(name.trim())changePage(at,p=>({...p,bookmark:name.trim()}))}}>{t('Save bookmark','Guardar marcador')}</Option>
  {page.bookmark&&<Option onClick={()=>changePage(at,({bookmark:_,...p})=>p)}>{t('Remove bookmark','Quitar marcador')}</Option>}
  <small>{t('Select a title to jump to it. Export includes the section up to the next heading. Personal bookmarks stay in the editable project.','Selecciona un título para ir a él. La exportación abarca la sección hasta el siguiente encabezado. Los marcadores propios se guardan en el proyecto editable.')}</small>
  <section className="outline">
   {personal.map(({name:label,i},k)=><Entry key={'p'+i} label={label} pages={Array.from({length:(personal[k+1]?.i??pages.length)-i},(_,j)=>i+j+1)}/>)}
   {[...new Set(pages.map(p=>p.src))].map(id=><SourceOutline key={id} id={id}/>)}
  </section>
  <Close/>
 </>
}
