import {useCallback,useEffect,useLayoutEffect,useRef,useState,type ButtonHTMLAttributes,type InputHTMLAttributes,type ReactNode,type Ref} from 'react'
import {paths,type IconName} from '../icons'
import {isLocked} from '../private/workspace'

export function Button({className='',...props}:ButtonHTMLAttributes<HTMLButtonElement>){
 return <button type="button" className={className} {...props}/>
}
export function RailButton({icon,label,iconOnly,...props}:{icon:IconName;label:string;iconOnly?:boolean}&ButtonHTMLAttributes<HTMLButtonElement>){
 return <Button title={label} {...props}>
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d={paths[icon]}/></svg>{!iconOnly&&label}
 </Button>
}
type InputProps=Omit<InputHTMLAttributes<HTMLInputElement>,'onChange'|'value'>
export function Field({label,value,onChange,ref,...props}:{label:string;value:string;onChange:(v:string)=>void;ref?:Ref<HTMLInputElement>}&InputProps){
 return <label>{label}<input ref={ref} type="text" autoComplete="off" aria-label={label} {...props} value={value} onChange={e=>onChange(e.target.value)}/></label>
}
export function Check({label,checked,onChange,hidden,disabled}:{label:string;checked:boolean;onChange:(v:boolean)=>void;hidden?:boolean;disabled?:boolean}){
 return <label hidden={hidden}>{label}<input type="checkbox" aria-label={label} disabled={disabled} checked={checked} onChange={e=>onChange(e.target.checked)}/></label>
}
export function Select({label,options,value,onChange,hidden,disabled}:{label:string;options:[string,string][];value:string;onChange:(v:string)=>void;hidden?:boolean;disabled?:boolean}){
 return <label hidden={hidden}>{label}<select disabled={disabled} value={value} onChange={e=>onChange(e.target.value)}>
  {options.map(([v,text])=><option key={v} value={v}>{text}</option>)}
 </select></label>
}
export function FilePicker({label,accept,disabled,onFile}:{label:string;accept:string;disabled?:boolean;onFile:(file:File)=>void}){
 return <label>{label}<input type="file" aria-label={label} accept={accept} disabled={disabled} onChange={e=>{const file=e.target.files?.[0];if(file)onFile(file)}}/></label>
}
export const Row=({className='',children,indent}:{className?:string;children:ReactNode;indent?:number})=><div className={'row '+className} style={indent?{paddingInlineStart:indent}:undefined}>{children}</div>

const iconAddress=()=>document.querySelector<HTMLLinkElement>('link[rel=icon]')?.href
export const Logo=({width=48,alt='Penko PDF'}:{width?:number;alt?:string})=><img src={iconAddress()} width={width} alt={alt}/>

/** Shows a finished canvas as it is, without copying its pixels. */
export function Bitmap({source}:{source:HTMLCanvasElement}){
 const host=useRef<HTMLDivElement>(null)
 useLayoutEffect(()=>host.current!.replaceChildren(source),[source])
 return <div ref={host} className="bitmap"/>
}
const slideTime=300
export const still=()=>matchMedia('(prefers-reduced-motion:reduce)').matches
/** Keeps a panel's contents until it has finished sliding shut. */
export function usePresence(open:boolean){
 const [present,setPresent]=useState(open)
 useEffect(()=>{
  if(open){setPresent(true);return}
  const timer=setTimeout(()=>setPresent(false),still()?0:slideTime)
  return()=>clearTimeout(timer)
 },[open])
 return open||present
}
/** Tells slow work whether its dialog is still open and the workspace unlocked. */
export function useLive(){
 const mounted=useRef(false)
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[])
 return useCallback(()=>mounted.current&&!isLocked(),[])
}
/** A modal dialog. A blocked one cannot be dismissed with Escape. */
export function Modal({id,className,blocked,onCancel,children}:{id?:string;className?:string;blocked?:boolean;onCancel:()=>void;children:ReactNode}){
 const ref=useRef<HTMLDialogElement>(null)
 useLayoutEffect(()=>{
  // Focus the dialog itself, so opening it never selects a button or a field.
  const dialog=ref.current
  dialog?.showModal()
  dialog?.focus()
  // Closing it returns the focus to where it was before.
  return()=>dialog?.close()
 },[])
 return <dialog ref={ref} tabIndex={-1} id={id} className={className}
  onCancel={e=>{if(e.target===ref.current){e.preventDefault();if(!blocked)onCancel()}}}
  onClose={e=>{if(e.target!==ref.current)return;if(blocked)ref.current?.showModal();else onCancel()}}>{children}</dialog>
}
