import {useEffect,useRef} from 'react'
import {choose} from '../actions'
import {exportChoice} from '../dialogs/Export'
import {markLabel,modes} from '../dialogs/Marks'
import {advancedTools} from '../dialogs/Tools'
import {t} from '../language'
import {highlightSelection} from '../selection'
import {rotatePage} from '../model'
import {zoomAt} from '../view'
import {changePage,getState,go,set,toggleFocus,useStore,type Mode} from '../store'
import {Button,Row} from './ui'

/** Goes to a page when the number is confirmed, not at every key. */
function PageNumber(){
 const {at,pages}=useStore(),input=useRef<HTMLInputElement>(null)
 useEffect(()=>{input.current!.value=String(at+1)},[at,pages])
 useEffect(()=>{
  const node=input.current!
  const commit=()=>{
   const n=Number(node.value)-1
   if(getState().pages[n])go(n);else node.value=String(getState().at+1)
  }
  node.addEventListener('change',commit)
  return()=>node.removeEventListener('change',commit)
 },[])
 return <input ref={input} type="number" min={1} max={pages.length} aria-label={t('Page','Página')}/>
}
/** Highlight marks the selected text at once. Without a selection it becomes a tool. */
function pickMode(mode:Mode){if(mode!=='highlight'||!highlightSelection())set({mode,picked:null})}
export function TopBar(){
 const s=useStore(),{pages,at,mode,placement,zoom}=s,highlight=mode==='highlight'
 if(!pages.length)return <div id="top" hidden/>
 return <div id="top">
  <Row className="docHead">
   <strong>{s.title}</strong>
   <Button onClick={advancedTools}>{t('Tools','Herramientas')}</Button>
   <Button id="focus" onClick={toggleFocus}>{s.focus?t('Exit focus','Salir del enfoque'):t('Focus','Concentración')}</Button>
   <Button onClick={()=>choose(true)}>{t('Add PDFs','Añadir PDF')}</Button>
   <Button onClick={()=>changePage(at,rotatePage)}>{t('Rotate','Girar')}</Button>
   <Button className="primary" onClick={()=>exportChoice()}>{t('Export','Exportar')}</Button>
  </Row>
  <Row>
   {modes().map(([key,label])=><Button key={key} className={mode===key?'active':''} aria-pressed={mode===key} onClick={()=>pickMode(key)}>{label}</Button>)}
   {!modes().some(([key])=>key===mode)&&<span className="hint">{markLabel({...placement,kind:mode}).slice(0,24)+' · '+(mode==='redact'||mode==='field'?t('Drag a rectangle','Traza un rectángulo'):t('Click to place','Pulsa para colocar'))}</span>}
   {mode!=='move'&&<input type="color" id="colour" aria-label={t('Colour','Color')} value={highlight?s.marker:s.ink} onChange={e=>set(highlight?{marker:e.target.value}:{ink:e.target.value})}/>}
   {!['move','highlight','field','redact'].includes(mode)&&<input type="range" min={1} max={12} aria-label={t('Size','Tamaño')} value={s.size} onChange={e=>set({size:Number(e.target.value)})}/>}
   <Row className="zoom">
    <Button disabled={!at} aria-label={t('Previous page','Página anterior')} onClick={()=>go(at-1)}>‹</Button>
    <PageNumber/>
    <span>/ {pages.length}</span>
    <Button disabled={at===pages.length-1} aria-label={t('Next page','Página siguiente')} onClick={()=>go(at+1)}>›</Button>
    <Button aria-label={t('Zoom out','Alejar')} onClick={()=>zoomAt(.8)}>−</Button>
    <Button title={t('Fit page','Ajustar página')} onClick={()=>set({fit:true,span:false})}>{s.ready?Math.round(zoom*100)+'%':t('Fit','Ajustar')}</Button>
    <Button aria-label={t('Zoom in','Acercar')} onClick={()=>zoomAt(1.25)}>+</Button>
    <Button aria-pressed={s.fit&&s.span} className={s.fit&&s.span?'active':''} onClick={()=>set({fit:true,span:true})}>{t('Width','Ancho')}</Button>
   </Row>
  </Row>
 </div>
}
