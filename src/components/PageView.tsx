import {memo,useEffect,useLayoutEffect,useMemo,useRef,useState,type CSSProperties,type PointerEvent} from 'react'
import {renderPage,type RenderedPage,type Source} from '../documents'
import {editMark,NewText,pointIn} from '../dialogs/Marks'
import {t} from '../language'
import {orderedMarks,redacted,type Mark,type PageEntry,type Point} from '../model'
import {markAt,markBox,moveMark,resizeMark,type Box} from '../objects'
import {context,paintMark} from '../paint'
import {engine} from '../pdfjs'
import {addMark,changePage,failure,getState,scrollToPage,set,show,useStore,workArea} from '../store'
import {zoomAt} from '../view'
import {Bitmap} from './ui'

function TextLayer({drawn,term}:{drawn:RenderedPage;term:string}){
 const layer=useRef<HTMLDivElement>(null),latest=useRef(term),[failed,setFailed]=useState(false)
 const mark=()=>{
  for(const span of layer.current?.querySelectorAll('span')||[])span.classList.toggle('found',!!latest.current&&!!span.textContent?.toLowerCase().includes(latest.current))
 }
 useEffect(()=>{
  const container=layer.current!
  let current=true
  async function run(){
   const [{pdf},textContentSource]=await Promise.all([engine(),drawn.page.getTextContent()])
   if(!current)return
   await pdf.renderTextLayer({textContentSource,container,viewport:drawn.page.getViewport({scale:getState().zoom,rotation:drawn.rotation})}).promise
   if(current)mark()
  }
  run().catch(()=>{if(current)setFailed(true)})
  return()=>{current=false;container.replaceChildren()}
 },[drawn])
 useEffect(()=>{latest.current=term;mark()},[term])
 return failed?null:<div ref={layer} className="textLayer"/>
}
/** Marks over the page, the drawing of new ones and moving the ones that are there. */
function Ink({drawn:{c,w,h,scale},page,at,current}:{drawn:RenderedPage;page:PageEntry;at:number;current:boolean}){
 const {mode,picked}=useStore(),canvas=useRef<HTMLCanvasElement>(null),stroke=useRef<Mark|null>(null)
 const chosen=mode==='move'&&picked?.page===at&&page.marks[picked.index]?picked.index:-1
 const moving=useRef<{from:Point;mark:Mark;next:Mark;resize:Box|null}|null>(null)
 function paint(){
  const ctx=context(canvas.current!),live=moving.current
  ctx.setTransform(scale,0,0,scale,0,0)
  ctx.clearRect(0,0,w+2,h+2)
  for(const a of orderedMarks(page))paintMark(ctx,live?.mark===a?live.next:a,w,h)
  if(stroke.current)paintMark(ctx,stroke.current,w,h)
  const mark=live?.next??page.marks[chosen],b=mark&&markBox(mark,w,h)
  if(!b)return
  const unit=1/getState().zoom
  ctx.strokeStyle='#1f6fd6';ctx.fillStyle='white';ctx.lineWidth=1.5*unit;ctx.setLineDash([5*unit,4*unit])
  ctx.strokeRect(b.x-3*unit,b.y-3*unit,b.w+6*unit,b.h+6*unit);ctx.setLineDash([])
  ctx.fillRect(b.x+b.w-4*unit,b.y+b.h-4*unit,10*unit,10*unit);ctx.strokeRect(b.x+b.w-4*unit,b.y+b.h-4*unit,10*unit,10*unit)
 }
 useLayoutEffect(paint)
 function down(e:PointerEvent<HTMLCanvasElement>){
  if(mode==='move'||mode==='watermark'||stroke.current||e.button!==0)return
  if(page.marks.length>=1000)return failure()
  if(!current)set({at})
  const {ink,marker,size,placement}=getState()
  const base={color:mode==='highlight'?marker:ink,points:[pointIn(e)],angle:0,size}
  // Without this, the end of the click takes the focus away from the new dialog.
  if(mode==='text')e.preventDefault()
  if(mode==='text')return show(t('Add text','Añadir texto'),<NewText apply={text=>addMark(at,{...base,kind:'text',text,size:size*5})}/>)
  if(mode==='stamp'||mode==='signature'||mode==='image'||mode==='field'){
   if(placement?.kind!==mode)return
   const mark:Mark={...base,...placement}
   if(mark.kind==='stamp')mark.size=size*5
   if(mark.kind==='signature')mark.color='#1d3963'
   if(mark.kind!=='field')return addMark(at,mark)
   stroke.current=mark
  }else stroke.current={...base,kind:mode}
  e.currentTarget.setPointerCapture(e.pointerId);paint()
 }
 function move(e:PointerEvent<HTMLCanvasElement>){
  const a=stroke.current
  if(!a||!e.currentTarget.hasPointerCapture(e.pointerId))return
  if(a.kind!=='ink')a.points.length=1
  if(a.points.length<10000)a.points.push(pointIn(e))
  paint()
 }
 function up(e:PointerEvent<HTMLCanvasElement>){
  const a=stroke.current
  if(!a||!e.currentTarget.hasPointerCapture(e.pointerId))return
  stroke.current=null
  if(a.kind!=='ink'){
   const from=a.points[0],to:Point=pointIn(e)
   if(from.some((n,k)=>Math.abs(n-to[k])<.001))return paint()
   a.points=[from,to]
  }
  addMark(at,a)
  if(a.kind==='field')set({mode:'move'})
 }
 // While reading, marks can be picked, moved and resized. The page's own text stays selectable around them.
 useEffect(()=>{
  const node=canvas.current!.parentElement!,events=new AbortController(),{signal}=events
  const place=(e:MouseEvent):Point=>{const r=node.getBoundingClientRect();return [(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height]}
  const found=(p:Point)=>{
   const mark=page.marks[chosen],b=mark&&markBox(mark,w,h),unit=1/getState().zoom
   const corner=!!b&&Math.abs(p[0]*w-b.x-b.w)<10*unit&&Math.abs(p[1]*h-b.y-b.h)<10*unit
   return corner?{index:chosen,resize:b}:{index:markAt(page.marks,p,w,h),resize:null}
  }
  node.addEventListener('pointerdown',e=>{
   if(getState().mode!=='move'||e.button!==0)return
   const p=place(e),{index,resize}=found(p)
   if(index<0){if(getState().picked)set({picked:null});return}
   e.preventDefault();e.stopPropagation();getSelection()?.removeAllRanges()
   const mark=page.marks[index]
   moving.current={from:p,mark,next:mark,resize};node.setPointerCapture(e.pointerId)
   if(document.activeElement instanceof HTMLElement)document.activeElement.blur()
   set({picked:{page:at,index},at})
  },{signal,capture:true})
  node.addEventListener('pointermove',e=>{
   const a=moving.current,p=place(e)
   if(!a){if(getState().mode==='move'&&e.pointerType!=='touch'){const f=found(p);node.style.cursor=f.resize?'nwse-resize':f.index<0?'':'move'}return}
   a.next=a.resize?resizeMark(a.mark,a.resize,p,w,h):moveMark(a.mark,p[0]-a.from[0],p[1]-a.from[1]);paint()
  },{signal})
  const end=()=>{
   const a=moving.current
   if(!a)return
   moving.current=null
   if(JSON.stringify(a.next)===JSON.stringify(a.mark))return paint()
   changePage(at,p=>({...p,marks:p.marks.map(m=>m===a.mark?a.next:m)}))
   set({picked:{page:at,index:page.marks.indexOf(a.mark)}})
  }
  node.addEventListener('pointerup',end,{signal});node.addEventListener('pointercancel',end,{signal})
  node.addEventListener('dblclick',e=>{
   if(getState().mode!=='move')return
   const {index}=found(place(e)),kind=page.marks[index]?.kind
   if(kind==='text'||kind==='stamp'||kind==='image'||kind==='signature'){e.preventDefault();editMark(at,index)}
  },{signal})
  return()=>events.abort()
 },[page,at,w,h,chosen])
 return <canvas ref={canvas} className={current?'ink':'overlay'} width={c.width} height={c.height}
  style={{touchAction:mode==='move'?'auto':'none',cursor:mode==='move'?undefined:'crosshair'}}
  onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={()=>{stroke.current=null;paint()}}/>
}
interface Size{w:number;h:number}
/** One page on the desk. It is only drawn while it is close to the visible area. */
const Sheet=memo(function Sheet({page,source,index,current,size}:{page:PageEntry;source:Source;index:number;current:boolean;size:Size}){
 const {mode,fit,zoom,tab,query}=useStore(),slot=useRef<HTMLDivElement>(null),[near,setNear]=useState(current)
 const covered=JSON.stringify(page.marks.filter(a=>a.kind==='redact'))
 // The picture depends on these alone: other marks are drawn above it.
 const view=useMemo(()=>({page,source,covered}),[source,page.num,page.angle,covered])
 const [drawn,setDrawn]=useState<{view:typeof view;result:RenderedPage|null}|null>(null)
 const factor=Math.min(3,Math.max(1.7,fit?1.7:zoom*devicePixelRatio)),known=drawn?.view===view?drawn:null,result=known?.result,wanted=near||current
 useEffect(()=>{
  const watch=new IntersectionObserver(entries=>setNear(entries.at(-1)!.isIntersecting),{root:workArea.current,rootMargin:'60% 0px'})
  watch.observe(slot.current!)
  return()=>watch.disconnect()
 },[])
 useEffect(()=>{
  if(!wanted)return setDrawn(null)
  let live=true
  // Pages that only pass by while scrolling fast are not drawn.
  const timer=setTimeout(()=>{
   renderPage(view.page,view.source,factor,{marks:false}).then(result=>{if(live)setDrawn({view,result})},()=>{if(live)setDrawn({view,result:null})})
  },current?0:80)
  return()=>{live=false;clearTimeout(timer)}
 },[view,factor,wanted])
 useLayoutEffect(()=>{
  if(!current)return
  set({ready:!!result})
  return()=>set({ready:false})
 },[current,!!result])
 const {w,h}=result??size,style={'--w':w,'--h':h} as CSSProperties
 return <div ref={slot} data-page={index} className={current?'page':'sheet'} style={style}>
  {result&&<>
   <Bitmap source={result.c}/>
   <Ink drawn={result} page={page} at={index} current={current}/>
   {mode==='move'&&!redacted(page)&&<TextLayer drawn={result} term={tab==='find'?query.toLowerCase().trim():''}/>}
  </>}
  {known&&!result&&<p>{t('Page unavailable','Página no disponible')}</p>}
 </div>
})
const measured=new WeakMap<Source,Map<string,Size>>()
const known=(p:PageEntry,s:Source)=>measured.get(s)?.get(p.num+':'+p.angle)
/** The size of every page, so the scroll bar is right before they are drawn. */
function useSizes(pages:PageEntry[],sources:Source[]){
 const [,again]=useState(0)
 useEffect(()=>{
  let live=true
  async function run(){
   let fresh=0
   for(const p of pages){
    const s=sources[p.src]
    if(known(p,s))continue
    try{
     const page=await s.doc.getPage(p.num);if(!live)return
     const {width:w,height:h}=page.getViewport({scale:1,rotation:(page.rotate+p.angle)%360})
     if(!measured.has(s))measured.set(s,new Map())
     measured.get(s)!.set(p.num+':'+p.angle,{w,h})
     if(++fresh===1||fresh%200===0)again(n=>n+1)
    }catch{/* The page itself tells that it cannot be shown. */}
   }
   // An earlier run may have measured pages without showing it.
   if(live)again(n=>n+1)
  }
  void run()
  return()=>{live=false}
 },[pages,sources])
 let last:Size={w:595,h:842}
 return pages.map(p=>last=known(p,sources[p.src])??last)
}
/** All the pages, one below the other. */
export function PageView(){
 const {pages,at,sources,fit,span,zoom}=useStore(),sizes=useSizes(pages,sources),scrolled=useRef(0)
 const w=Math.max(...sizes.map(s=>s.w)),h=Math.max(...sizes.map(s=>s.h))
 useLayoutEffect(()=>{
  const area=workArea.current
  if(!area)return
  const resize=()=>{
   const {fit,span,zoom}=getState(),wide=(area.clientWidth-40)/w,next=Math.max(.01,fit?Math.min(span?wide:Math.min(wide,(area.clientHeight-40)/h),span?4:2):zoom)
   if(Math.abs(next-zoom)>.0005)set({zoom:next})
  }
  resize()
  const watch=new ResizeObserver(resize)
  watch.observe(area)
  return()=>watch.disconnect()
 },[w,h,fit,span])
 // Buttons and lists change the page: the desk follows. While scrolling it is the other way round.
 useLayoutEffect(()=>{
  if(at!==scrolled.current){scrolled.current=at;scrollToPage(at)}
 },[at,pages])
 useLayoutEffect(()=>{if(fit)scrollToPage(getState().at)},[fit,span,fit&&zoom])
 useEffect(()=>{
  const area=workArea.current!,events=new AbortController(),{signal}=events
  let frame=0
  const look=()=>{
   frame=0
   const box=area.getBoundingClientRect(),now=getState().at
   const part=(n:Element|null)=>{
    if(!n)return 0
    const r=n.getBoundingClientRect(),seen=Math.min(r.bottom,box.bottom)-Math.max(r.top,box.top)
    return Math.max(0,seen/Math.min(r.height,box.height))
   }
   let best=now,most=part(area.querySelector('[data-page="'+now+'"]'))+.02
   for(const n of area.querySelectorAll('[data-page]')){const p=part(n);if(p>most){most=p;best=Number(n.getAttribute('data-page'))}}
   if(best!==now){scrolled.current=best;set({at:best})}
  }
  area.addEventListener('scroll',()=>{frame||=requestAnimationFrame(look)},{signal})
  area.addEventListener('wheel',e=>{
   if(!e.ctrlKey&&!e.metaKey)return
   e.preventDefault();zoomAt(Math.exp(-Math.max(-60,Math.min(60,e.deltaY*(e.deltaMode?20:1)))*.004),e.clientX,e.clientY)
  },{signal,passive:false})
  return()=>{events.abort();cancelAnimationFrame(frame)}
 },[])
 useEffect(()=>()=>set({ready:false}),[])
 return <div className="surface" style={{'--scale-factor':zoom} as CSSProperties}>
  {pages.map((p,i)=><Sheet key={i} page={p} source={sources[p.src]} index={i} current={i===at} size={sizes[i]}/>)}
 </div>
}
