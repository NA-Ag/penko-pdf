import {useEffect,useRef,useState,type ButtonHTMLAttributes} from 'react'
import {createPortal} from 'react-dom'
import {Modal} from '../components/ui'
import {t} from '../language'
import {useStore} from '../store'
import {backup,dismiss,encryptDocument,importBackup,listCopies,lock,saveSnapshot,unlockCopy,unlockWorkspace,vault,type CopyInfo,type UnlockTarget} from './workspace'

type Act=(work:()=>unknown)=>void
interface StepProps{act:Act;busy:boolean}
function ActButton({act,busy,work,...props}:StepProps&{work:()=>unknown}&ButtonHTMLAttributes<HTMLButtonElement>){
 return <button type="button" {...props} disabled={busy||props.disabled} onClick={()=>act(work)}/>
}
const Cancel=()=><button type="button" onClick={dismiss}>{t('Cancel','Cancelar')}</button>
function Password({label=t('Workspace password','Contraseña del espacio'),value,onChange,focus,onEnter}:{label?:string;value:string;onChange:(v:string)=>void;focus?:boolean;onEnter?:()=>void}){
 const ref=useRef<HTMLInputElement>(null)
 useEffect(()=>{if(focus)ref.current?.focus()},[focus])
 return <label>{label}<input ref={ref} type="password" autoComplete="off" aria-label={label} value={value} onChange={e=>onChange(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')onEnter?.()}}/></label>
}
function Menu({act,busy}:StepProps){
 const {active}=vault.use(),{pages}=useStore(),[copies,setCopies]=useState<CopyInfo[]>([])
 useEffect(()=>{
  let current=true
  act(async()=>{const rows=await listCopies();if(current)setCopies(rows)})
  return()=>{current=false}
 },[])
 const button={act,busy},open=(target:UnlockTarget,remove:boolean)=>vault.set({view:{name:'unlock',target,remove}})
 return <>
  <h2>{t('Private workspace','Espacio privado')}</h2>
  <p>{t('Encrypted browser recovery every 60 seconds while editing. Screen locks after 5 idle minutes. Locking hides the editor but open content can remain in memory. Close the tab when finished.','Recuperación cifrada en el navegador cada 60 segundos al editar. La pantalla se bloquea tras 5 minutos de inactividad. El contenido abierto puede quedar en memoria. Cierra la pestaña al terminar.')}</p>
  <p>{t('Dates and sizes remain visible. Exports and ordinary saves may be readable. Clearing site data can erase all recovery copies. Keep a separate backup.','Las fechas y tamaños siguen visibles. Las exportaciones y copias normales pueden ser legibles. Borrar los datos del sitio puede eliminar la recuperación. Conserva un respaldo aparte.')}</p>
  {active?<>
   <ActButton {...button} work={backup}>{t('Encrypted backup','Respaldo cifrado')}</ActButton>
   <ActButton {...button} work={()=>void lock()}>{t('Lock now','Bloquear ahora')}</ActButton>
   <ActButton {...button} work={saveSnapshot}>{t('Save encrypted snapshot','Guardar instantánea cifrada')}</ActButton>
  </>:!!pages.length&&<button type="button" onClick={()=>vault.set({view:{name:'create'}})}>{t('Start private workspace','Iniciar espacio privado')}</button>}
  <Cancel/>
  <label>{t('Open encrypted backup','Abrir respaldo cifrado')}<input type="file" accept=".pprivate" onChange={e=>{const file=e.target.files?.[0];if(file)act(()=>importBackup(file))}}/></label>
  <section>{copies.map(copy=><div key={copy.id}>
   <strong>{new Date(copy.date).toLocaleString()+' · '+Math.ceil(copy.size/1024)+' KiB'}</strong>
   {copy.id===active?<span>{t('Current recovery','Recuperación actual')}</span>:<>
    <button type="button" onClick={()=>open(copy,false)}>{t('Open private copy','Abrir copia privada')}</button>
    <button type="button" onClick={()=>open(copy,true)}>{t('Delete copy','Eliminar copia')}</button>
   </>}
  </div>)}</section>
 </>
}
function Create({act,busy}:StepProps){
 const [first,setFirst]=useState(''),[second,setSecond]=useState('')
 return <>
  <h2>{t('Start private workspace','Iniciar espacio privado')}</h2>
  <p>{t('Use at least 12 characters. A lost password cannot be recovered. Existing copies are unchanged.','Usa al menos 12 caracteres. No se puede recuperar la contraseña. Las copias existentes no cambian.')}</p>
  <Password value={first} onChange={setFirst}/>
  <Password label={t('Repeat password','Repite la contraseña')} value={second} onChange={setSecond}/>
  <ActButton act={act} busy={busy} disabled={first.trim().length<12||first!==second} work={()=>encryptDocument(first)}>{t('Encrypt this document','Cifrar este documento')}</ActButton>
  <Cancel/>
 </>
}
function Unlock({act,busy,target,remove}:StepProps&{target:UnlockTarget;remove:boolean}){
 const [password,setPassword]=useState('')
 return <>
  <h2>{remove?t('Delete encrypted copy?','¿Eliminar la copia cifrada?'):t('Open private copy','Abrir copia privada')}</h2>
  <p>{new Date(target.date).toLocaleString()}</p>
  <p>{remove?t('Only this browser copy is removed. Downloads, other versions and device backups remain.','Solo se elimina esta copia del navegador. Se conservan descargas, otras versiones y respaldos del dispositivo.'):t('This replaces the open document, including unsaved edits. Recovery starts in a new copy.','Esto reemplaza el documento abierto y los cambios sin guardar. La recuperación comienza en una copia nueva.')}</p>
  <Password value={password} onChange={setPassword}/>
  <ActButton act={act} busy={busy} work={()=>unlockCopy(target,password,remove)}>{remove?t('Confirm deletion','Confirmar eliminación'):t('Unlock and replace','Desbloquear y reemplazar')}</ActButton>
  <Cancel/>
 </>
}
function Locked({act,busy,note}:StepProps&{note:'saving'|'saved'|'failed'}){
 const [password,setPassword]=useState(''),unlock=()=>unlockWorkspace(password)
 return <>
  <h2>{t('Workspace locked','Espacio bloqueado')}</h2>
  <p>{note==='saving'?t('Saving…','Guardando…'):note==='saved'?t('Recovery saved','Recuperación guardada'):t('Recovery failed. Unlock before closing.','Falló la recuperación. Desbloquea antes de cerrar.')}</p>
  {note!=='saving'&&<>
   <Password value={password} onChange={setPassword} focus onEnter={()=>act(unlock)}/>
   <ActButton act={act} busy={busy} work={unlock}>{t('Unlock workspace','Desbloquear espacio')}</ActButton>
  </>}
 </>
}
/** One screen of the panel. It shows an error when the action it started fails. */
function Step(){
 const {view}=vault.use(),[busy,setBusy]=useState(false),[failed,setFailed]=useState(false)
 const act:Act=async work=>{
  setBusy(true)
  try{await work()}catch{setFailed(true)}finally{setBusy(false)}
 }
 const props={act,busy}
 return <>
  {view?.name==='menu'?<Menu {...props}/>:view?.name==='create'?<Create {...props}/>:view?.name==='unlock'?<Unlock {...props} target={view.target} remove={view.remove}/>:view?.name==='locked'?<Locked {...props} note={view.note}/>:null}
  {failed&&<p role="alert">{t('Could not complete. Check the password, file and browser storage.','No se pudo completar. Revisa la contraseña, el archivo y el espacio del navegador.')}</p>}
 </>
}
export function PrivatePanel(){
 const {view,badge}=vault.use(),locked=view?.name==='locked'
 // These sit directly in the page body, so locking can hide everything else.
 return createPortal(<>
  {badge!=='none'&&<button type="button" className="privateBadge" onClick={()=>void lock()}>{badge==='failed'?t('Recovery failed · Retry','Falló la recuperación · Reintentar'):t('Private · Lock','Privado · Bloquear')}</button>}
  {view&&<Modal key={locked?'locked':'open'} className={'privatePanel'+(locked?' curtain':'')} blocked={locked} onCancel={dismiss}><Step key={view.name==='menu'?view.visit:view.name}/></Modal>}
 </>,document.body)
}
