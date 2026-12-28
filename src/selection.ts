import {type Mark,type Point} from './model'
import {change,getState} from './store'

/** Highlights the text selected on the pages, one band for each line. */
export function highlightSelection(){
 const s=getSelection()
 if(!s||s.isCollapsed||!s.rangeCount)return false
 const {pages,marker}=getState(),next=[...pages],bands=[...s.getRangeAt(0).getClientRects()].filter(r=>r.width>1&&r.height>1)
 let added=0
 for(const node of document.querySelectorAll('[data-page]')){
  if(!node.querySelector('.textLayer')||!s.containsNode(node.querySelector('.textLayer')!,true))continue
  const p=node.getBoundingClientRect(),at=Number(node.getAttribute('data-page')),lines:DOMRect[]=[]
  for(const r of bands){
   const middle=r.top+r.height/2
   // The page itself is also part of a long selection.
   if(middle<p.top||middle>p.bottom||r.right<p.left||r.left>p.right||r.height>p.height*.4)continue
   const same=lines.findIndex(l=>Math.abs(l.top+l.height/2-middle)<Math.min(l.height,r.height)*.5&&r.left<l.right+r.height*2&&r.right>l.left-r.height*2)
   if(same<0){lines.push(r);continue}
   const l=lines[same],left=Math.min(l.left,r.left),top=Math.min(l.top,r.top)
   lines[same]=new DOMRect(left,top,Math.max(l.right,r.right)-left,Math.max(l.bottom,r.bottom)-top)
  }
  const place=(x:number,y:number):Point=>[Math.max(0,Math.min(1,(x-p.left)/p.width)),Math.max(0,Math.min(1,(y-p.top)/p.height))]
  const marks=lines.map((l):Mark=>({kind:'highlight',color:marker,angle:0,size:3,points:[place(l.left,l.top),place(l.right,l.bottom)]}))
  if(!marks.length||next[at].marks.length+marks.length>1000)continue
  next[at]={...next[at],marks:[...next[at].marks,...marks]};added+=marks.length
 }
 if(!added)return false
 change({pages:next});s.removeAllRanges();return true
}
