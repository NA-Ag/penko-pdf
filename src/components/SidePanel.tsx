import {memo,useEffect,useLayoutEffect,useRef,useState,type RefObject} from 'react'
import {pageText} from '../documents'
import {editMark,markLabel} from '../dialogs/Marks'
import {bookmarks,organize} from '../dialogs/Pages'
import {t} from '../language'
import {markText,redacted,type PageEntry} from '../model'
import {requestPreview} from '../previews'
import {changePage,getState,go,placePage,set,setPanel,useStore,type State} from '../store'
import {Bitmap,Button,Field,Row,usePresence} from './ui'
import {tabs} from './Rails'

const dragged='application/x-penko-page'
const Thumb=memo(function Thumb({page,index,active,scroller}:{page:PageEntry;index:number;active:boolean;scroller:RefObject<HTMLDivElement|null>}){
 const button=useRef<HTMLButtonElement>(null),[near,setNear]=useState(false)
 const [picture,setPicture]=useState<{page:PageEntry;canvas:HTMLCanvasElement}|null>(null),source=getState().sources[page.src]
 useEffect(()=>{
  const watch=new IntersectionObserver(entries=>setNear(entries.at(-1)!.isIntersecting),{root:scroller.current,rootMargin:'200px'})
  watch.observe(button.current!)
  return()=>watch.disconnect()
 },[scroller])
 useEffect(()=>{
  if(!near)return setPicture(null)
  let wanted=true
  requestPreview(page,source,()=>wanted,canvas=>{if(wanted)setPicture({page,canvas})})
  return()=>{wanted=false}
 },[near,page,source])
 return <button ref={button} type="button" className={active?'active':''} aria-label={t('Page ','Página ')+(index+1)} title={source.name+' · '+page.num} onClick={()=>go(index)}
  draggable onDragStart={e=>{e.dataTransfer.setData(dragged,String(index));e.dataTransfer.effectAllowed='move'}} onDragOver={e=>{if(e.dataTransfer.types.includes(dragged))e.preventDefault()}}
  onDrop={e=>{const from=e.dataTransfer.getData(dragged);if(from){e.preventDefault();e.stopPropagation();placePage(Number(from),index)}}}>
  {(page.bookmark?'★ ':'')+(index+1)}
  {near&&picture?.page===page&&<Bitmap source={picture.canvas}/>}
 </button>
})
function Pages({scroller}:{scroller:RefObject<HTMLDivElement|null>}){
 const {pages,at}=useStore(),list=useRef<HTMLDivElement>(null)
 useLayoutEffect(()=>{
  const item=list.current!.children[at],panel=scroller.current!
  if(item instanceof HTMLElement)panel.scrollTop=Math.max(0,item.offsetTop-list.current!.offsetTop-panel.clientHeight/2+150)
 },[at,pages,scroller])
 return <>
  <Button className="primary full" onClick={organize}>{t('Organize pages','Organizar páginas')}</Button>
  <Button className="full outlineBtn" onClick={bookmarks}>{t('Bookmarks','Marcadores')}</Button>
  <div className="thumbs" ref={list}>{pages.map((p,i)=><Thumb key={i} page={p} index={i} active={i===at} scroller={scroller}/>)}</div>
 </>
}
function Find(){
 const {pages,query,findRequest}=useStore(),[text,setText]=useState(query),input=useRef<HTMLInputElement>(null)
 const [hits,setHits]=useState<{page:number;excerpt:string}[]>([]),[done,setDone]=useState(false)
 useEffect(()=>input.current?.select(),[findRequest])
 useEffect(()=>{
  const timer=setTimeout(()=>set({query:text}),160)
  return()=>clearTimeout(timer)
 },[text])
 useEffect(()=>{
  const term=query.toLowerCase().trim(),{sources}=getState()
  let current=true
  setHits([]);setDone(false)
  async function run(){
   for(const [page,p] of pages.entries()){
    if(redacted(p))continue
    let content
    try{content=await pageText(p,sources[p.src])+' '+p.marks.map(markText).join(' ')}catch{continue}
    if(!current)return
    const pos=content.toLowerCase().indexOf(term)
    if(pos!==-1){
     const excerpt=content.slice(Math.max(0,pos-35),pos+term.length+48)
     setHits(old=>[...old,{page,excerpt}])
    }
   }
   setDone(true)
  }
  if(term)void run()
  return()=>{current=false}
 },[pages,query])
 return <>
  <Field ref={input} label={t('Find text','Buscar texto')} type="search" value={text} onChange={setText}/>
  <div>
   {done&&<p>{hits.length?t('Pages found · ','Páginas encontradas · ')+hits.length:t('No matches. Scans may lack a text layer.','Sin resultados. Los escaneos pueden no tener texto.')}</p>}
   {hits.map(({page,excerpt})=><Button key={page} className="pageBtn" onClick={()=>{set({mode:'move'});go(page)}}>{t('Page ','Página ')+(page+1)}<small>{excerpt}</small></Button>)}
  </div>
 </>
}
function Marks(){
 const {pages,at}=useStore(),page=pages[at],hide=redacted(page)
 return <>
  <h4>{t('Current page','Página actual')}</h4>
  {!page.marks.length&&<p>{t('Choose a drawing tool above to mark this page.','Elige una herramienta de dibujo para marcar esta página.')}</p>}
  {page.marks.map((a,n)=>{
   const editable=a.kind==='text'||a.kind==='stamp'||a.kind==='image'||a.kind==='signature'
   return <Row key={n}>
    {editable?<Button className="pageBtn" onClick={()=>editMark(at,n)}>{markLabel(hide?{kind:a.kind}:a)}</Button>:<span>{markLabel(a)}</span>}
    <Button aria-label={t('Remove mark ','Quitar marca ')+(n+1)} onClick={()=>changePage(at,p=>({...p,marks:p.marks.toSpliced(n,1)}))}>×</Button>
   </Row>
  })}
  {pages.map((p,n)=>n!==at&&!!p.marks.length&&<Button key={n} className="pageBtn" onClick={()=>go(n)}>{t('Page ','Página ')+(n+1)+' · '+p.marks.length}</Button>)}
 </>
}
function Details(){
 const {pages,at,sources}=useStore(),page=pages[at],source=sources[page.src],hide=redacted(page),[text,setText]=useState('')
 useEffect(()=>{
  let current=true
  setText('')
  if(!hide)pageText(page,source).then(s=>{if(current)setText(s||'—')},()=>{if(current)setText('—')})
  return()=>{current=false}
 },[page,source,hide])
 return <>
  <strong>{source.name}</strong>
  <p>{t('Original page ','Página original ')+page.num}</p>
  <h4>{t('Page text','Texto de la página')}</h4>
  <p>{hide?t('Text hidden on a page marked for redaction.','Texto oculto en una página marcada para censura.'):text}</p>
 </>
}
const contents:Record<State['tab'],typeof Pages>={pages:Pages,find:Find,notes:Marks,info:Details}
/** Slides open and shut. The contents stay until the panel has finished closing. */
export function SidePanel({open}:{open:boolean}){
 const {tab,pages}=useStore(),present=usePresence(open)&&pages.length>0,scroller=useRef<HTMLDivElement>(null),Content=contents[tab]
 return <aside id="panel" inert={!open}><div className="panelBody" ref={scroller}>{present&&<>
  <Row className="panelHead">
   <h3>{tabs().find(([key])=>key===tab)![1]}</h3>
   <Button aria-label={t('Close panel','Cerrar panel')} onClick={()=>setPanel(false)}>×</Button>
  </Row>
  <Content key={tab} scroller={scroller}/>
 </>}</div></aside>
}
