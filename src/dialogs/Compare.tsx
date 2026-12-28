import {useEffect,useRef,useState} from 'react'
import {Bitmap,Button,Field,FilePicker,Row} from '../components/ui'
import {dispose,loadPDF,renderPage,type Source} from '../documents'
import {t} from '../language'
import {pageEntry} from '../model'
import {pixelDifference} from '../paint'
import {show,useStore} from '../store'
import {Close} from './Messages'

export const comparePages=()=>show(t('Compare PDFs','Comparar PDF'),<Compare/>,{className:'comparison'})
interface Views{first:HTMLCanvasElement;second:HTMLCanvasElement;diff:HTMLCanvasElement}
function Compare(){
 const {pages,sources,at}=useStore(),second=useRef<Source|null>(null),token=useRef(0)
 const [first,setFirst]=useState(String(at+1)),[other,setOther]=useState('1')
 const [stats,setStats]=useState(''),[views,setViews]=useState<Views|null>(null),[mode,setMode]=useState<'pair'|'diff'>('pair'),[loading,setLoading]=useState(false)
 useEffect(()=>()=>{token.current++;if(second.current)dispose([second.current])},[])
 async function render(left:string,right:string){
  const id=++token.current,p=pages[Number(left)-1],num=Number(right),src=second.current
  setViews(null)
  if(!p||!src||!Number.isInteger(num)||num<1||num>src.doc.numPages)return setStats(t('Choose two valid pages.','Elige dos páginas válidas.'))
  setStats(t('Comparing…','Comparando…'))
  try{
   const [a,b]=await Promise.all([renderPage(p,sources[p.src],1,{maxSide:1400}),renderPage(pageEntry(0,num),src,1,{maxSide:1400})])
   if(id!==token.current)return
   const diff=pixelDifference(a.c,b.c)
   setStats(pages.length+' / '+src.doc.numPages+' '+t('pages','páginas')+' · '+(a.w!==b.w||a.h!==b.h?t('Page sizes differ. ','Los tamaños difieren. '):'')+(diff.changed?t('Changed pixels in red · ','Píxeles distintos en rojo · ')+diff.changed:t('No visible changes at preview scale.','Sin cambios visibles a esta escala.')))
   setViews({first:a.c,second:b.c,diff:diff.canvas});setMode('pair')
  }catch{if(id===token.current)setStats(t('Cannot compare these pages.','No se pueden comparar estas páginas.'))}
 }
 async function load(file:File){
  const id=++token.current
  setViews(null);setLoading(true)
  if(second.current)dispose([second.current])
  second.current=null
  try{
   if(file.size>80000000)throw Error()
   const src=await loadPDF(file.name,new Uint8Array(await file.arrayBuffer()))
   if(id!==token.current)return dispose([src])
   second.current=src
   const page=String(Math.min(+first||1,src.doc.numPages))
   setOther(page);await render(first,page)
  }catch{if(id===token.current)setStats(t('Choose a readable PDF without a password.','Elige un PDF legible sin contraseña.'))}
  finally{setLoading(false)}
 }
 return <>
  <FilePicker label={t('Second PDF','Segundo PDF')} accept="application/pdf,.pdf" disabled={loading} onFile={file=>void load(file)}/>
  <Row>
   <Field label={t('Current page','Página actual')} type="number" min={1} max={pages.length} disabled={loading} value={first} onChange={v=>{setFirst(v);void render(v,other)}}/>
   <Field label={t('Other page','Otra página')} type="number" min={1} max={second.current?.doc.numPages} disabled={loading} value={other} onChange={v=>{setOther(v);void render(first,v)}}/>
  </Row>
  <p>{stats}</p>
  <Row>{views&&<><Button onClick={()=>setMode('pair')}>{t('Side by side','Lado a lado')}</Button><Button onClick={()=>setMode('diff')}>{t('Differences','Diferencias')}</Button></>}</Row>
  <section className={mode}>{views&&(mode==='pair'?<><Bitmap source={views.first}/><Bitmap source={views.second}/></>:<Bitmap source={views.diff}/>)}</section>
  <Close/>
 </>
}
