import {spanish,t} from './language'
import {checkPages,type PageEntry} from './model'
import {context,decodeImage,images,newCanvas,release} from './paint'
import {dispose,loadPDF,type PasswordPrompt,type Source} from './documents'
import {Cancel,Option,Password} from './dialogs/Messages'
import {clearPreviews} from './previews'
import * as privacy from './private/workspace'
import {adopt as adoptSaved,leave,replaceSafely,seal,start,type Origin,type Packed} from './saving/autosave'
import {type Layout,change,close,closeSides,failure,getState,newPages,restorePanel,set,show,workArea} from './store'

export const waiting=()=>show(t('Opening…','Abriendo…'),null,{blocked:true})
const askPassword:PasswordPrompt=(reply,stop,again)=>show(again?t('Try another password','Prueba otra contraseña'):t('Protected PDF','PDF protegido'),
 <Password reply={value=>{waiting();reply(value)}} stop={stop}/>,{onCancel:stop})

function adopt(sources:Source[],pages:PageEntry[],title:string,origin:Origin,at=0){
 const keep=new Set(pages.flatMap(p=>p.marks.flatMap(a=>a.kind==='image'?[a.data]:[])))
 for(const data of images.keys())if(!keep.has(data))images.delete(data)
 privacy.reset();leave();clearPreviews();dispose(getState().sources);workArea.current?.scrollTo(0,0)
 closeSides();restorePanel()
 set({sources,pages,title,at,dirty:false,past:[],future:[],query:'',fit:true,mode:'move',tab:'pages',focus:false,placement:null,signature:null,stampText:''})
 adoptSaved(sources.some(s=>s.locked)?'protected':origin)
}
export const closeDocument=()=>replace(()=>adopt([],[],'','start'))
export function replace(action:()=>void){
 if(!getState().dirty)return action()
 replaceSafely(action,()=>askDiscard(action))
}
export function askDiscard(action:()=>void){
 show(t('Discard unsaved changes?','¿Descartar cambios sin guardar?'),<><Cancel/><Option onClick={action}>{t('Discard and continue','Descartar y continuar')}</Option></>)
}
const isPicture=(f:File)=>f.type.startsWith('image/')&&f.type!=='image/svg+xml'
/** A picture as a one-page PDF, at most as large as an A3 sheet. */
async function picturePage(f:File){
 const img=await createImageBitmap(f),k=Math.min(1,4000/Math.max(img.width,img.height)),c=newCanvas(Math.max(1,Math.round(img.width*k)),Math.max(1,Math.round(img.height*k))),g=context(c)
 g.fillStyle='white';g.fillRect(0,0,c.width,c.height);g.drawImage(img,0,0,c.width,c.height);img.close()
 const scale=Math.min(.75,1190/Math.max(c.width,c.height)),w=c.width*scale,h=c.height*scale,pdf=new jspdf.jsPDF({unit:'pt',format:[w,h],orientation:w>h?'landscape':'portrait',compress:true})
 pdf.addImage(c.toDataURL('image/jpeg',.93),'JPEG',0,0,w,h);release(c)
 return new Uint8Array(pdf.output('arraybuffer'))
}
let loading=false,adding=false
export async function openFiles(files:File[],append:boolean,origin:Origin='file'){
 if(!files.length||loading)return
 closeSides()
 append=append&&getState().pages.length>0
 loading=true;waiting()
 const next:Source[]=[]
 try{
  const old=append?getState().sources:[]
  const bytes=files.reduce((n,f)=>n+f.size,0)+old.reduce((n,s)=>n+s.data.length,0)
  if(bytes>80000000||files.length+old.length>100)throw Error()
  for(const f of files)next.push(await loadPDF(f.name,isPicture(f)?await picturePage(f):new Uint8Array(await f.arrayBuffer()),askPassword))
  const entries=next.flatMap((s,k)=>newPages(s,old.length+k)),{pages}=getState()
  if(entries.length+(append?pages.length:0)>1000)throw Error()
  close()
  // Pages from a protected PDF are not kept in this browser.
  if(append&&next.some(s=>s.locked))seal(false)
  if(append)change({pages:[...pages,...entries],at:pages.length},{sources:[...old,...next]})
  else adopt(next,entries,files[0].name.replace(/\.(pdf|png|jpe?g|webp|gif|bmp|avif)$/i,'').slice(0,120),origin)
 }catch{dispose(next);failure()}finally{loading=false}
}
export function choose(append=false){
 adding=append
 document.querySelector<HTMLInputElement>('#source')?.click()
}
export function sourceChosen(files:File[]){
 if(adding)void openFiles(files,true)
 else replace(()=>void openFiles(files,false))
}

function base64(data:Uint8Array){
 let s=''
 for(let n=0;n<data.length;n+=8192)s+=String.fromCharCode(...data.subarray(n,n+8192))
 return btoa(s)
}
export function capture(){
 const {pages,sources,title}=getState()
 if(!pages.length)throw Error()
 const used=[...new Set(pages.map(p=>p.src))]
 const raw=JSON.stringify({format:'pdf1',title,pages:pages.map(p=>({...p,src:used.indexOf(p.src)})),files:used.map(k=>[sources[k].name,base64(sources[k].data)])})
 if(raw.length>130000000)throw Error()
 return raw
}
async function restore(raw:string){
 const b=JSON.parse(raw) as {format?:unknown;title?:unknown;pages?:unknown;files?:unknown},next:Source[]=[]
 if(b.format!=='pdf1'||typeof b.title!=='string'||!Array.isArray(b.files)||b.files.length>100)throw Error()
 try{
  for(const [name,data] of b.files as unknown[][]){
   if(typeof name!=='string'||typeof data!=='string')throw Error()
   next.push(await loadPDF(name,Uint8Array.from(atob(data),c=>c.charCodeAt(0)),askPassword))
  }
  const pages=checkPages(b.pages,next)
  for(const p of pages)for(const a of p.marks)if(a.kind==='image')await decodeImage(a.data)
  close();adopt(next,pages,b.title,'protected')
 }catch(e){close();dispose(next);throw e}
}
export const startPrivacy=()=>privacy.startWorkspace({capture,restore,close:closeSides})

// Each source file is stored once. Later saves only write the marks and the page order.
const sourceKeys=new WeakMap<Source,string>()
function keyOf(source:Source){
 let key=sourceKeys.get(source)
 if(!key)sourceKeys.set(source,key=crypto.randomUUID())
 return key
}
// Undo steps name their source files by key, since positions change when unused files are left out.
interface StoredStep{pages:(Omit<PageEntry,'src'>&{src:string})[];at:number;title:string}
const storedSteps=new WeakMap<Layout,StoredStep>()
const steps={
 read(){
  const {past,future,sources}=getState()
  const plain=(list:Layout[])=>list.map(layout=>{
   let step=storedSteps.get(layout)
   if(!step)storedSteps.set(layout,step={at:layout.at,title:layout.title,pages:layout.pages.map(p=>({...p,src:keyOf(sources[p.src])}))})
   return step
  })
  return [plain(past),plain(future)] as [StoredStep[],StoredStep[]]
 },
 async write(past:StoredStep[],future:StoredStep[]){
  const {sources}=getState(),position=new Map(sources.map((s,i)=>[sourceKeys.get(s),i]))
  const live=(list:StoredStep[])=>list.map(step=>{
   const layout:Layout={...step,pages:step.pages.map(p=>{
    const src=position.get(p.src)
    if(src===undefined)throw Error('source')
    return {...p,src}
   })}
   storedSteps.set(layout,step);return layout
  })
  const next={past:live(past),future:live(future)}
  for(const layout of [...next.past,...next.future])for(const p of layout.pages)for(const a of p.marks)if(a.kind==='image')await decodeImage(a.data)
  if(getState().sources===sources)set(next)
 }
}
function packSaved():Packed{
 const {pages,sources,title,at,past,future}=getState(),used=[...new Set([pages,...past.map(l=>l.pages),...future.map(l=>l.pages)].flatMap(list=>list.map(p=>p.src)))]
 const parts=used.map(k=>{
  const {data}=sources[k]
  return {key:keyOf(sources[k]),size:data.length,data:()=>data}
 })
 return {parts,body:JSON.stringify({title,at,pages:pages.map(p=>({...p,src:used.indexOf(p.src)})),files:used.map((k,i)=>[sources[k].name,parts[i].key])})}
}
async function openSaved(body:string,parts:Map<string,unknown>){
 const saved=JSON.parse(body) as {title:string;at:number;pages:unknown;files:[string,string][]},next:Source[]=[]
 if(!saved.files.length)return adopt([],[],'','start')
 waiting()
 try{
  for(const [name,key] of saved.files){
   const source=await loadPDF(name,parts.get(key) as Uint8Array<ArrayBuffer>)
   sourceKeys.set(source,key);next.push(source)
  }
  const pages=checkPages(saved.pages,next)
  for(const p of pages)for(const a of p.marks)if(a.kind==='image')await decodeImage(a.data)
  close();adopt(next,pages,saved.title,'file',pages[saved.at]?saved.at:0)
 }catch(e){close();dispose(next);throw e}
}
/** Turns on saving and opens the last document. */
export async function startSaving(ready:()=>void){
 const openLast=await start({t,name:()=>getState().title,pack:packSaved,open:openSaved,steps,blank:()=>adopt([],[],'','start'),busy:()=>loading})
 ready()
 await openLast()
}
export function fileSize(bytes:number){
 return new Intl.NumberFormat(spanish()?'es-MX':'en-US',{maximumFractionDigits:2}).format(bytes/1048576)+' MiB'
}
