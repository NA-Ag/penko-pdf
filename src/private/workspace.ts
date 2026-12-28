import {seal} from '../saving/autosave'
import {createStore} from '../create-store'

// Per-document encrypted recovery. No document names or keys in the index.
const app='pdf',idle=300000
type Bytes=Uint8Array<ArrayBuffer>
interface StoredRecord{id:string;salt:Bytes;iv:Bytes;cipher:ArrayBuffer|Bytes;date:number}
interface Session{key:CryptoKey|null;salt:Bytes;id:string;version:number;iv:Bytes;proof:ArrayBuffer}
export interface CopyInfo{id:string;date:number;size:number}
export type UnlockTarget={id:string;date:number;external?:StoredRecord}
export type View=null|{name:'menu';visit:number}|{name:'create'}|{name:'unlock';target:UnlockTarget;remove:boolean}|{name:'locked';note:'saving'|'saved'|'failed'}
interface Hooks{capture:()=>string;restore:(text:string)=>Promise<void>;close:()=>void}

export const vault=createStore({view:null as View,badge:'none' as 'none'|'ok'|'failed',active:null as string|null})
let hooks:Hooks,active:Session|null=null,busy=false,curtain=false,last=Date.now(),visits=0
const encoder=new TextEncoder()
const bytes=(n:number)=>crypto.getRandomValues(new Uint8Array(n))
const context=(id:string)=>encoder.encode('penko-private-1/'+app+'/'+id)
export const isLocked=()=>curtain

async function keyForPass(password:string,salt:Bytes){
 const raw=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveKey'])
 return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},raw,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
async function access<T=undefined>(mode:IDBTransactionMode,fn:(s:IDBObjectStore,tx:IDBTransaction)=>IDBRequest<T>|void):Promise<T|undefined>{
 const db=await new Promise<IDBDatabase>((resolve,reject)=>{
  const r=indexedDB.open('private-'+app,1)
  r.onupgradeneeded=()=>r.result.createObjectStore('records',{keyPath:'id'})
  r.onerror=()=>reject(r.error)
  r.onsuccess=()=>resolve(r.result)
 })
 try{return await new Promise<T|undefined>((resolve,reject)=>{
  const tx=db.transaction('records',mode)
  tx.onabort=()=>reject(tx.error)
  const result=fn(tx.objectStore('records'),tx)
  tx.oncomplete=()=>resolve(result?.result)
 })}finally{db.close()}
}
const stored=(id:string)=>access<StoredRecord>('readonly',s=>s.get(id))
async function read(target:UnlockTarget,password:string){
 const row=target.external||await stored(target.id)
 if(!row)throw Error()
 const key=await keyForPass(password,row.salt)
 const data=await crypto.subtle.decrypt({name:'AES-GCM',iv:row.iv,additionalData:context(target.id)},key,row.cipher)
 return {row,text:new TextDecoder().decode(data),key}
}
async function write(session:Session,copy=false){
 if(busy||!session.key)throw Error()
 busy=true
 try{
  const id=copy?crypto.randomUUID():session.id
  const iv=bytes(12),date=Date.now()
  const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:context(id)},session.key,encoder.encode(hooks.capture()))
  if(session!==active)throw Error()
  const record:StoredRecord={id,salt:session.salt,iv,cipher,date}
  await access('readwrite',(s,tx)=>{
   if(copy||!session.version){s.add(record);return}
   const r:IDBRequest<StoredRecord|undefined>=s.get(id)
   r.onsuccess=()=>{
    if(r.result?.date!==session.version||active!==session)return tx.abort()
    s.put(record)
   }
  })
  if(!copy)session.version=date
 }finally{busy=false}
}
export function reset(){
 if(curtain)throw Error()
 if(active)active.key=null
 active=null;vault.set({badge:'none',active:null})
}
function activate(session:Session){
 seal()
 active=session;last=Date.now()
 vault.set({badge:'ok',active:session.id})
}
async function startSession(key:CryptoKey,salt:Bytes):Promise<Session>{
 const iv=bytes(12)
 return {key,salt,id:crypto.randomUUID(),version:0,iv,proof:await crypto.subtle.encrypt({name:'AES-GCM',iv},key,bytes(16))}
}
export function openMenu(){
 if(curtain)return
 hooks.close()
 vault.set({view:{name:'menu',visit:++visits}})
}
export const dismiss=()=>vault.set({view:null})
/** True while the same step is still on screen. */
const showing=(view:View)=>vault.get().view===view&&!curtain

export async function encryptDocument(password:string){
 const view=vault.get().view,salt=bytes(16),key=await keyForPass(password,salt)
 if(!showing(view)||active)return
 const state=await startSession(key,salt)
 active=state
 try{await write(state)}catch{if(active===state)reset();throw Error()}
 if(active===state&&!curtain){activate(state);dismiss()}
}
/** Opens or deletes a copy. The password is checked first in both cases. */
export async function unlockCopy(target:UnlockTarget,password:string,remove:boolean){
 const view=vault.get().view,{key,text,row}=await read(target,password)
 if(!showing(view))return
 if(row.date!==target.date||busy)throw Error()
 if(remove){
  await access('readwrite',(s,tx)=>{
   const r:IDBRequest<StoredRecord|undefined>=s.get(target.id)
   r.onsuccess=()=>{if(r.result?.date!==row.date)tx.abort();else s.delete(target.id)}
  })
  return openMenu()
 }
 await hooks.restore(text)
 reset()
 const state=await startSession(key,row.salt)
 activate(state)
 dismiss()
 try{await write(state)}catch{if(active===state)vault.set({badge:'failed'})}
}
export async function saveSnapshot(){
 if(!active)throw Error()
 await write(active,true);openMenu()
}
export async function backup(){
 const state=active
 if(!state)throw Error()
 await write(state)
 const r=await stored(state.id)
 if(!r||state!==active||curtain)return
 const a=document.createElement('a')
 a.download='Penko-'+app+'.pprivate'
 a.href=URL.createObjectURL(new Blob([encoder.encode(r.id),r.salt,r.iv,r.cipher]))
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
export async function importBackup(file:File){
 const view=vault.get().view
 if(file.size<80||file.size>200000000)throw Error()
 const data=new Uint8Array(await file.arrayBuffer())
 if(!showing(view))return
 const id=new TextDecoder().decode(data.subarray(0,36)),date=file.lastModified
 if(!/^[0-9a-f-]{36}$/.test(id))throw Error()
 vault.set({view:{name:'unlock',remove:false,target:{id,date,external:{id,date,salt:data.slice(36,52),iv:data.slice(52,64),cipher:data.slice(64)}}}})
}
export async function listCopies():Promise<CopyInfo[]>{
 const rows:CopyInfo[]=[]
 await access('readonly',s=>{
  const req=s.openCursor()
  req.onsuccess=()=>{
   const cursor=req.result
   if(!cursor)return
   const {id,date,cipher}=cursor.value as StoredRecord
   rows.push({id,date,size:cipher?.byteLength||0})
   cursor.continue()
  }
 })
 return rows.sort((a,b)=>b.date-a.date)
}
export async function lock(){
 const state=active
 if(!state||curtain)return
 curtain=true
 const note=(value:'saving'|'saved'|'failed')=>vault.set({view:{name:'locked',note:value}})
 note('saving')
 try{
  while(busy)await new Promise(r=>setTimeout(r,50))
  await write(state)
  state.key=null
  note('saved')
 }catch{state.key=null;note('failed')}
}
export async function unlockWorkspace(password:string){
 const state=active
 if(!state)throw Error()
 const key=await keyForPass(password,state.salt)
 await crypto.subtle.decrypt({name:'AES-GCM',iv:state.iv},key,state.proof)
 if(active!==state)throw Error()
 state.key=key;last=Date.now();curtain=false;dismiss()
}
export function startWorkspace(value:Hooks){
 hooks=value
 for(const event of ['keydown','pointerdown','input','wheel','drop','paste'])window.addEventListener(event,e=>{
  if(!active)return
  const stop=()=>{e.preventDefault();e.stopImmediatePropagation()}
  if(!curtain&&Date.now()-last>=idle){void lock();return stop()}
  if(curtain&&(event==='drop'||!(e.target instanceof Node&&document.querySelector('.privatePanel')?.contains(e.target))))return stop()
  if(e.isTrusted&&!curtain)last=Date.now()
 },{capture:true,passive:false})
 setInterval(()=>{if(active&&!curtain&&Date.now()-last>=idle)void lock()},5000)
 let previous=0
 setInterval(async()=>{
  const s=active
  if(!s||curtain||busy||previous>=last||vault.get().view)return
  const time=last
  try{await write(s);previous=time;if(active===s)vault.set({badge:'ok'})}catch{if(active===s)vault.set({badge:'failed'})}
 },60000)
}
