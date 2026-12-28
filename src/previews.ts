import {renderPage,type Source} from './documents'
import type {PageEntry} from './model'

// Limit cached thumbnail bitmaps and concurrent preview work for large files.
// Pages are never changed in place, so the page itself identifies its picture.
const cache=new Map<PageEntry,HTMLCanvasElement>()
let queue:(()=>Promise<void>)[]=[],rendering=0

export function clearPreviews(){cache.clear();queue=[]}
export function requestPreview(page:PageEntry,source:Source,wanted:()=>boolean,done:(c:HTMLCanvasElement)=>void){
 const known=cache.get(page)
 if(known)return done(known)
 queue.push(async()=>{
  if(!wanted())return
  const q=await source.doc.getPage(page.num)
  if(!wanted())return
  const {width,height}=q.getViewport({scale:1,rotation:(page.angle+q.rotate)%360})
  const {c}=await renderPage(page,source,Math.min(290/width,360/height))
  if(!wanted())return
  cache.set(page,c)
  if(cache.size>18)cache.delete(cache.keys().next().value!)
  done(c)
 })
 drain()
}
function drain(){
 while(rendering<2&&queue.length){
  rendering++
  queue.shift()!().catch(()=>{}).finally(()=>{rendering--;drain()})
 }
}
