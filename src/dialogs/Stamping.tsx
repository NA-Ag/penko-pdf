import {useState} from 'react'
import {Field,Select} from '../components/ui'
import {t} from '../language'
import {tryPages,type Mark,type PageEntry,type Point} from '../model'
import {markBox} from '../objects'
import {change,failure,getState,show,useStore} from '../store'
import {Cancel,Option} from './Messages'

/** Adds one mark to several pages as a single undo step. */
async function addToPages(ids:number[],make:(p:PageEntry,i:number)=>Mark){
 const {pages,sources}=getState(),next=[...pages]
 try{
  for(const [i,id] of ids.entries()){
   const p=pages[id],page=await sources[p.src].doc.getPage(p.num)
   if(p.marks.length>=1000)throw Error()
   const {width,height}=page.getViewport({scale:1,rotation:(page.rotate+p.angle)%360}),mark=make(p,i)
   if(mark.kind==='text'){
    // The first point is the place on the page: 0 left or top, .5 middle, 1 right or bottom.
    const box=markBox(mark,width,height)!,[u,v]=mark.points[0],gap=30
    mark.points=[[(gap+u*(width-2*gap-box.w))/width,(gap*.7+v*(height-1.4*gap-box.h))/height].map(n=>Math.max(0,Math.min(1,n))) as Point]
   }
   next[id]={...p,marks:[...p.marks,mark]}
  }
  if(getState().pages!==pages)throw Error()
  change({pages:next})
 }catch{failure()}
}
const everyPage=()=>'1-'+getState().pages.length
export const pageNumbers=()=>show(t('Page numbers and headers','Números de página y encabezados'),<Numbers/>)
function Numbers(){
 const {pages}=useStore(),[text,setText]=useState(t('Page {n} of {total}','Página {n} de {total}')),[place,setPlace]=useState('0.5,1'),[start,setStart]=useState('1'),[size,setSize]=useState('10'),[range,setRange]=useState(everyPage)
 const ids=tryPages(range,pages.length),first=Number(start),big=Number(size),valid=!!ids&&!!text.trim()&&Number.isInteger(first)&&big>=5&&big<=60
 const top=t('Top','Arriba'),bottom=t('Bottom','Abajo'),left=t('left','izquierda'),centre=t('centre','centro'),right=t('right','derecha')
 return <>
  <Field label={t('Text','Texto')} value={text} onChange={setText} maxLength={200}/>
  <small>{t('{n} is the page number and {total} the last one.','{n} es el número de página y {total}, el último.')}</small>
  <Select label={t('Place','Lugar')} value={place} onChange={setPlace} options={[['0.5,1',bottom+', '+centre],['1,1',bottom+', '+right],['0,1',bottom+', '+left],['0.5,0',top+', '+centre],['1,0',top+', '+right],['0,0',top+', '+left]]}/>
  <Field label={t('First number','Primer número')} type="number" value={start} onChange={setStart}/>
  <Field label={t('Size','Tamaño')} type="number" value={size} onChange={setSize}/>
  <Field label={t('Pages','Páginas')} value={range} onChange={setRange} maxLength={5000}/>
  <Option className="primary" disabled={!valid} onClick={()=>void addToPages(ids!,(_,i)=>({kind:'text',color:'#333333',angle:0,size:big,points:[place.split(',').map(Number) as Point],text:text.replaceAll('{n}',String(first+i)).replaceAll('{total}',String(first+ids!.length-1))}))}>{t('Add to pages','Añadir a las páginas')}</Option>
  <Cancel/>
 </>
}
export const watermark=()=>show(t('Watermark','Marca de agua'),<Watermark/>)
function Watermark(){
 const {pages}=useStore(),[text,setText]=useState(t('DRAFT','BORRADOR')),[color,setColor]=useState('#b72f42'),[range,setRange]=useState(everyPage),ids=tryPages(range,pages.length)
 return <>
  <Field label={t('Text','Texto')} value={text} onChange={setText} maxLength={60}/>
  <Field label={t('Colour','Color')} type="color" value={color} onChange={setColor}/>
  <Field label={t('Pages','Páginas')} value={range} onChange={setRange} maxLength={5000}/>
  <Option className="primary" disabled={!ids||!text.trim()} onClick={()=>void addToPages(ids!,()=>({kind:'watermark',color,angle:0,size:10,points:[[.5,.5]],text:text.trim()}))}>{t('Add to pages','Añadir a las páginas')}</Option>
  <Cancel/>
 </>
}
