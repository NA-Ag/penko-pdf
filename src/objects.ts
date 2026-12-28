import type {Mark,Point} from './model'
import {context,newCanvas} from './paint'

export interface Box{x:number;y:number;w:number;h:number}
let pen:CanvasRenderingContext2D|undefined
function widest(text:string,font:string){
 const ctx=pen??=context(newCanvas(1,1));ctx.font=font
 return Math.max(...text.split('\n').map(line=>ctx.measureText(line).width))
}
/** The area of a mark in page points. Watermarks cover the whole page and cannot be picked. */
export function markBox(a:Mark,w:number,h:number):Box|null{
 if(a.kind==='watermark')return null
 if(a.kind==='ink'||a.kind==='highlight'||a.kind==='box'||a.kind==='redact'||a.kind==='field'){
  const xs=a.points.map(p=>p[0]*w),ys=a.points.map(p=>p[1]*h),pad=a.kind==='ink'?a.size/2+2:0
  const x=Math.min(...xs)-pad,y=Math.min(...ys)-pad
  return {x,y,w:Math.max(...xs)+pad-x,h:Math.max(...ys)+pad-y}
 }
 const [bw,bh]=a.kind==='text'?[widest(a.text,a.size+'px sans-serif'),a.text.split('\n').length*a.size*1.24]
  :a.kind==='stamp'?[widest(a.text,'bold '+a.size+'px sans-serif')+14,a.size+14]
  :a.kind==='image'?[a.size*50,a.size*50*a.ratio]:[a.size*50,a.size*50/3]
 const [x,y]=[a.points[0][0]*w,a.points[0][1]*h],turned=a.angle%180!==0,[tw,th]=turned?[bh,bw]:[bw,bh]
 return {x:x-(a.angle===90||a.angle===180?tw:0),y:y-(a.angle===180||a.angle===270?th:0),w:tw,h:th}
}
/** The highest mark under a point. Lines are only found close to their stroke. */
export function markAt(marks:Mark[],[u,v]:Point,w:number,h:number){
 const x=u*w,y=v*h
 for(let i=marks.length-1;i>=0;i--){
  const a=marks[i],b=markBox(a,w,h)
  if(!b||x<b.x-3||y<b.y-3||x>b.x+b.w+3||y>b.y+b.h+3)continue
  if(a.kind==='ink'&&!a.points.some(([px,py],k)=>{
   const [qx,qy]=a.points[k+1]??[px,py],dx=(qx-px)*w,dy=(qy-py)*h,t=Math.max(0,Math.min(1,((x-px*w)*dx+(y-py*h)*dy)/(dx*dx+dy*dy||1)))
   return Math.hypot(px*w+t*dx-x,py*h+t*dy-y)<a.size/2+5
  }))continue
  // The inside of an empty rectangle belongs to the page.
  if(a.kind==='box'&&x>b.x+6&&y>b.y+6&&x<b.x+b.w-6&&y<b.y+b.h-6)continue
  return i
 }
 return -1
}
const within=(n:number)=>Math.max(0,Math.min(1,n))
export function moveMark(a:Mark,dx:number,dy:number):Mark{
 // The whole mark stops at the edge, so its shape never changes.
 const xs=a.points.map(p=>p[0]),ys=a.points.map(p=>p[1])
 const x=Math.max(-Math.min(...xs),Math.min(1-Math.max(...xs),dx)),y=Math.max(-Math.min(...ys),Math.min(1-Math.max(...ys),dy))
 return {...a,points:a.points.map(([u,v]):Point=>[within(u+x),within(v+y)])}
}
/** Resizes from the lower right corner of the mark. */
export function resizeMark(a:Mark,box:Box,to:Point,w:number,h:number):Mark{
 const nw=Math.max(6,to[0]*w-box.x),nh=Math.max(6,to[1]*h-box.y)
 if(a.points.length>1){
  const sx=nw/Math.max(1,box.w),sy=nh/Math.max(1,box.h)
  return {...a,points:a.points.map(([u,v]):Point=>[within((box.x+(u*w-box.x)*sx)/w),within((box.y+(v*h-box.y)*sy)/h)])}
 }
 return {...a,size:Math.max(1,Math.min(80,Math.round(a.size*Math.max(nw/Math.max(1,box.w),nh/Math.max(1,box.h))*10)/10))}
}
