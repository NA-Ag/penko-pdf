import {useSyncExternalStore} from 'react'

export function createStore<S extends object>(initial:S){
 let state=initial
 const listeners=new Set<()=>void>()
 const get=()=>state
 return {
  get,
  set(patch:Partial<S>){state={...state,...patch};listeners.forEach(fn=>fn())},
  use:()=>useSyncExternalStore(fn=>{listeners.add(fn);return()=>listeners.delete(fn)},get)
 }
}
