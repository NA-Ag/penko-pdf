import {useEffect,useState} from 'react'
import {Button,Check,Select,useLive} from '../components/ui'
import {dispose} from '../documents'
import {checkReplacement,linesTogether,openTextEditor,replacementLines,replaceText,type TextEditor} from '../edit-text'
import {t} from '../language'
import {change,close,getState,hasRedactions,show} from '../store'
import {Cancel} from './Messages'

export const editSourceText=()=>show(t('Edit existing text','Editar texto existente'),<EditText/>)
function EditText(){
 const live=useLive(),[target]=useState(()=>{const {pages,at,sources}=getState();return {page:pages[at],at,source:sources[pages[at].src]}})
 const [editor,setEditor]=useState<TextEditor|null>(null),[failed,setFailed]=useState(false)
 useEffect(()=>{
  if(hasRedactions()||getState().sources.length>=100)return setFailed(true)
  openTextEditor(target.page,target.source).then(e=>{if(live())setEditor(e)}).catch(()=>{if(live())setFailed(true)})
 },[live,target])
 if(editor)return <Editor editor={editor} target={target}/>
 return <><small>{failed?t('No supported lines on this page. Scans, complex fonts, forms and redacted documents cannot be edited here.','No hay líneas compatibles. No se pueden editar aquí escaneos, fuentes complejas, formularios ni documentos con censuras.'):t('Reading page…','Leyendo página…')}</small><Cancel/></>
}
function Editor({editor,target}:{editor:TextEditor;target:{page:ReturnType<typeof getState>['pages'][number];at:number;source:ReturnType<typeof getState>['sources'][number]}}){
 const live=useLive(),{runs,fonts}=editor
 const [first,setFirst]=useState(0),[count,setCount]=useState(1),[text,setText]=useState(runs[0].text),[wrap,setWrap]=useState(false)
 const [busy,setBusy]=useState(false),[failed,setFailed]=useState(false)
 const chosen=runs.slice(first,first+count),font=fonts.get(chosen[0].face)!,together=linesTogether(editor,first)
 function select(from:number,lines:number){
  setFirst(from);setCount(lines);setWrap(false);setText(runs.slice(from,from+lines).map(r=>r.text).join('\n'))
 }
 let values:string[]=[],note='',ready=false
 try{
  values=replacementLines(font,chosen,text,wrap)
  const {wider,same}=checkReplacement(font,chosen,values)
  ready=!same
  note=wider?t('Wider than the original. Check for overlap.','Más ancho que el original. Revisa si se superpone.'):wrap?values.join('\n'):''
 }catch{note=t('Use supported characters and fill each selected line.','Usa caracteres compatibles y completa cada línea seleccionada.')}
 async function apply(){
  setBusy(true)
  try{
   const used=getState().sources.reduce((sum,s)=>sum+s.data.length,0)
   const next=await replaceText(editor,chosen,values,target.source.name,80000000-used)
   const {pages,sources}=getState()
   if(!live()||pages[target.at]!==target.page){dispose([next]);throw Error()}
   close()
   change({pages:pages.with(target.at,{...target.page,src:sources.length,num:1})},{sources:[...sources,next]})
  }catch{if(live()){setFailed(true);setBusy(false)}}
 }
 return <>
  <small>{failed?t('Could not verify this change. Try different characters or a shorter line.','No se pudo verificar el cambio. Prueba otros caracteres o una línea más breve.'):t('Simple standard-font lines only. Keep replacements short. Check spacing after applying.','Solo líneas sencillas con fuentes estándar. Usa textos breves y revisa el espaciado al aplicar.')}</small>
  <Select label={t('Original text','Texto original')} disabled={busy} value={String(first)} onChange={v=>select(Number(v),1)} options={runs.map((r,i)=>[String(i),(i+1)+' · '+r.text])}/>
  <Select label={t('Lines to edit','Líneas para editar')} disabled={busy} hidden={together===1} value={String(count)} onChange={v=>select(first,Number(v))} options={Array.from({length:together},(_,i)=>[String(i+1),String(i+1)])}/>
  <textarea aria-label={t('Replacement','Reemplazo')} rows={4} maxLength={2000} disabled={busy} value={text} onChange={e=>setText(e.target.value)}/>
  <Check label={t('Wrap within original widths','Ajustar al ancho original')} disabled={busy} checked={wrap} onChange={setWrap}/>
  <small className="preserve">{note}</small>
  <Button className="primary" disabled={busy||!ready} onClick={()=>void apply()}>{t('Apply','Aplicar')}</Button>
  <Cancel/>
 </>
}
