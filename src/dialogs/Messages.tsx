import {useEffect,useRef,useState,type ReactNode} from 'react'
import {Button,Field} from '../components/ui'
import {t} from '../language'
import {close} from '../store'

/** Closes the dialog before running its action. */
export function Option({onClick,...props}:{onClick?:()=>void;className?:string;disabled?:boolean;title?:string;children:ReactNode}){
 return <Button {...props} onClick={()=>{close();onClick?.()}}/>
}
export const Cancel=({onClick}:{onClick?:()=>void})=><Option onClick={onClick}>{t('Cancel','Cancelar')}</Option>
export const Close=()=><Option>{t('Close','Cerrar')}</Option>
export const Failure=()=><>
 <p>{t('Check the file, password or size. Try fewer pages or a smaller export.','Revisa el archivo, la contraseña o el tamaño. Prueba con menos páginas o una exportación más pequeña.')}</p><Cancel/>
</>
export function Password({reply,stop}:{reply:(password:string)=>void;stop:()=>void}){
 const [value,setValue]=useState(''),input=useRef<HTMLInputElement>(null)
 useEffect(()=>input.current?.focus(),[])
 return <>
  <Field ref={input} label={t('PDF password','Contraseña del PDF')} type="password" value={value} onChange={setValue} onKeyDown={e=>{if(e.key==='Enter')reply(value)}}/>
  <Button className="primary" onClick={()=>reply(value)}>{t('Unlock','Desbloquear')}</Button>
  <Cancel onClick={stop}/>
 </>
}
