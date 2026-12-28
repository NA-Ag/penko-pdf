import {createRef,type ReactNode} from 'react'
import {createStore} from './create-store'
import type {Source} from './documents'
import {touch} from './saving/autosave'
import {preference} from './saving/preferences'
import {t} from './language'
import {pageEntry,redacted,type MarkKind,type Mark,type PageEntry,type Point,type Tool} from './model'
import {Failure} from './dialogs/Messages'

export type Mode='move'|Tool
export type Tab='pages'|'find'|'notes'|'info'
export interface Layout{pages:PageEntry[];at:number;title:string}
export interface DialogState{id:number;title:string;body:ReactNode;className?:string;onCancel?:()=>void;blocked?:boolean}
export interface State extends Layout{
 sources:Source[];mode:Mode;placement:MarkKind|null;signature:Point[][]|null;stampText:string
 zoom:number;fit:boolean;/** Fits the width instead of the whole page. */span:boolean;ready:boolean
 /** The mark chosen on the page. */
 picked:{page:number;index:number}|null
 tab:Tab;panel:boolean;drawer:boolean;menu:boolean;focus:boolean;dark:boolean;query:string;findRequest:number
 dirty:boolean;past:Layout[];future:Layout[];ink:string;marker:string;size:number
 dialog:DialogState|null
}
export const wide=matchMedia('(min-width:981px)')
let panelPreference=true,dialogs=0
const store=createStore<State>({
 sources:[],pages:[],at:0,title:'',mode:'move',placement:null,signature:null,stampText:'',
 zoom:1,fit:true,span:false,ready:false,picked:null,
 tab:'pages',panel:wide.matches,drawer:false,menu:false,focus:false,dark:preference('dark',false),query:'',findRequest:0,
 dirty:false,past:[],future:[],ink:'#b72f42',marker:'#ffda26',size:3,dialog:null
})
export const getState=store.get,useStore=store.use
export function set(patch:Partial<State>){
 store.set(patch)
 if(patch.dirty)touch()
}
/** The scrolling area behind the page. */
export const workArea=createRef<HTMLElement>()

export function show(title:string,body:ReactNode,options:Pick<DialogState,'className'|'onCancel'|'blocked'>={}){
 set({dialog:{id:++dialogs,title,body,...options}})
}
export const close=()=>set({dialog:null})
export const failure=()=>show(t('Could not complete','No se pudo completar'),<Failure/>)

export function closeSides(){
 set({drawer:false,menu:false,...(wide.matches?{}:{panel:false})})
}
export function setPanel(panel:boolean){
 if(wide.matches)panelPreference=panel
 set({panel})
}
export const restorePanel=()=>set({panel:wide.matches&&panelPreference})

const layout=():Layout=>{const {pages,at,title}=getState();return {pages,at,title}}
/** Applies one edit as a single undo step. Pages are replaced, never changed in place. */
export function change(patch:Partial<Layout>,extra:Partial<State>={}){
 set({picked:null,past:[...getState().past,layout()].slice(-50),future:[],dirty:true,...patch,...extra})
}
export function changePage(index:number,edit:(p:PageEntry)=>PageEntry){
 change({pages:getState().pages.map((p,i)=>i===index?edit(p):p)})
}
/** Removes the chosen mark. */
export function removePicked(){
 const {picked,pages}=getState()
 if(!picked||!pages[picked.page]?.marks[picked.index])return false
 changePage(picked.page,p=>({...p,marks:p.marks.toSpliced(picked.index,1)}));return true
}
export const addMark=(index:number,mark:Mark)=>changePage(index,p=>({...p,marks:[...p.marks,mark]}))
export function historyStep(back:boolean){
 const {past,future}=getState(),next=(back?past:future).at(-1)
 if(!next)return
 set({...next,picked:null,dirty:true,past:back?past.slice(0,-1):[...past,layout()],future:back?[...future,layout()]:future.slice(0,-1)})
}
export const hasRedactions=()=>getState().pages.some(redacted)

export function go(n:number){
 if(!getState().pages[n])return
 closeSides()
 if(getState().at===n)scrollToPage(n);else set({at:n,picked:null})
}
/** Brings a page to the top of the desk, or to its middle when it fits. */
export function scrollToPage(n:number){
 const area=workArea.current,page=area?.querySelector<HTMLElement>('[data-page="'+n+'"]')
 if(!area||!page)return
 const a=area.getBoundingClientRect(),r=page.getBoundingClientRect()
 area.scrollTop+=r.top-a.top-Math.max(12,(a.height-r.height)/2)
}
export function movePage(offset:number){
 const {pages,at}=getState()
 if(!pages[at+offset])return
 const copy=[...pages],[p]=copy.splice(at,1)
 copy.splice(at+offset,0,p)
 change({pages:copy,at:at+offset})
}
/** Puts a page in another place, as when it is dragged in the list. */
export function placePage(from:number,to:number){
 const {pages}=getState()
 if(from===to||!pages[from]||!pages[to])return
 const copy=[...pages],[p]=copy.splice(from,1)
 copy.splice(to,0,p);change({pages:copy,at:to})
}
export function toggleFocus(){
 const focus=!getState().focus
 if(focus)closeSides()
 set({focus,...(focus?{mode:'move'}:{})})
}
export function findText(){
 if(getState().focus)toggleFocus()
 closeSides();setPanel(true)
 set({tab:'find',findRequest:getState().findRequest+1})
}
/** Changes the zoom from the size on screen, including when it was fitted. */
export const adjustZoom=(factor:number)=>{
 const {pages,zoom}=getState()
 if(pages.length)set({fit:false,zoom:Math.min(4,Math.max(.15,zoom*factor))})
}
export const pickTool=(mode:Tool,placement:MarkKind|null=null)=>set({mode,placement})
export const newPages=(source:Source,index:number)=>Array.from({length:source.doc.numPages},(_,i)=>pageEntry(index,i+1))
