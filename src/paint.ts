import type {Mark} from './model'

/** Decoded pictures by their data address, so drawing a mark never has to wait. */
export const images=new Map<string,HTMLImageElement>()
export async function decodeImage(data:string){
 const known=images.get(data)
 if(known)return known
 const img=new Image();img.src=data;await img.decode()
 if(img.width*img.height>12000000)throw Error()
 images.set(data,img);return img
}
export function context(canvas:HTMLCanvasElement,options?:CanvasRenderingContext2DSettings){
 const ctx=canvas.getContext('2d',options)
 if(!ctx)throw Error()
 return ctx
}
export function newCanvas(width:number,height:number){
 const c=document.createElement('canvas')
 c.width=width;c.height=height;return c
}
/** Frees a canvas's pixels at once instead of waiting for the browser. */
export const release=(c:HTMLCanvasElement)=>{c.width=c.height=1}
export async function toBlob(c:HTMLCanvasElement,type='image/png',quality?:number){
 const blob=await new Promise<Blob|null>(resolve=>c.toBlob(resolve,type,quality))
 if(!blob)throw Error()
 return blob
}
export function paintMark(ctx:CanvasRenderingContext2D,a:Mark,w:number,h:number){
 const [x,y]=a.points[0],[u,v]=a.points.at(-1)!
 ctx.save()
 ctx.strokeStyle=ctx.fillStyle=a.color
 ctx.lineWidth=a.size;ctx.lineJoin=ctx.lineCap='round'
 if(a.kind==='redact'){
  const k=ctx.getTransform().a
  ctx.resetTransform();ctx.fillStyle='#000'
  const l=Math.floor(Math.min(x,u)*w*k),top=Math.floor(Math.min(y,v)*h*k)
  ctx.fillRect(l,top,Math.ceil(Math.max(x,u)*w*k)-l,Math.ceil(Math.max(y,v)*h*k)-top)
 }else if(a.kind==='field'){
  ctx.fillStyle='#d7e9ff';ctx.fillRect(x*w,y*h,(u-x)*w,(v-y)*h)
  ctx.lineWidth=1;ctx.strokeRect(x*w,y*h,(u-x)*w,(v-y)*h)
 }else if(a.kind==='ink'){
  ctx.beginPath();ctx.moveTo(x*w,y*h)
  for(const [xx,yy] of a.points)ctx.lineTo(xx*w,yy*h)
  if(a.points.length===1)ctx.lineTo(x*w+.01,y*h)
  ctx.stroke()
 }else if(a.kind==='highlight'){
  ctx.globalAlpha=.37;ctx.fillRect(x*w,y*h,(u-x)*w,(v-y)*h)
 }else if(a.kind==='box')ctx.strokeRect(x*w,y*h,(u-x)*w,(v-y)*h)
 else{
  ctx.translate(x*w,y*h);ctx.rotate(a.angle*Math.PI/180)
  if(a.kind==='watermark'){
   const [pw,ph]=a.angle%180?[h,w]:[w,h]
   ctx.rotate(-Math.atan2(ph,pw));ctx.globalAlpha=.16;ctx.textAlign='center';ctx.textBaseline='middle'
   ctx.font='bold 100px sans-serif'
   ctx.font='bold '+Math.min(ph*.22,100*.78*Math.hypot(pw,ph)/ctx.measureText(a.text).width)+'px sans-serif';ctx.fillText(a.text,0,0)
  }
  if(a.kind==='stamp'){
   ctx.font='bold '+a.size+'px sans-serif';ctx.textBaseline='top';ctx.lineWidth=1.5
   ctx.strokeRect(0,0,ctx.measureText(a.text).width+14,a.size+14);ctx.fillText(a.text,7,7)
  }else if(a.kind==='image'){
   const img=images.get(a.data)
   if(img)ctx.drawImage(img,0,0,a.size*50,a.size*50*a.ratio)
  }else if(a.kind==='signature'){
   ctx.lineWidth=1.6
   for(const s of a.strokes){
    ctx.beginPath()
    for(const [xx,yy] of s)ctx.lineTo(xx*a.size*50,yy*a.size*50/3)
    ctx.stroke()
   }
  }else if(a.kind==='text'){
   ctx.font=a.size+'px sans-serif';ctx.textBaseline='top'
   a.text.split('\n').forEach((s,i)=>ctx.fillText(s,0,i*a.size*1.24))
  }
 }
 ctx.restore()
}
// Compare at the same resolution. A size mismatch is reported, not stretched.
export function pixelDifference(first:HTMLCanvasElement,second:HTMLCanvasElement){
 const width=Math.max(first.width,second.width),height=Math.max(first.height,second.height)
 const canvas=newCanvas(width,height),ctx=context(canvas,{willReadFrequently:true})
 const read=(src:HTMLCanvasElement)=>{
  ctx.fillStyle='white';ctx.fillRect(0,0,width,height);ctx.drawImage(src,0,0)
  return ctx.getImageData(0,0,width,height)
 }
 const before=read(first),after=read(second)
 let changed=0
 for(let n=0;n<after.data.length;n+=4){
  const diff=Math.max(Math.abs(before.data[n]-after.data[n]),Math.abs(before.data[n+1]-after.data[n+1]),Math.abs(before.data[n+2]-after.data[n+2]))
  if(diff>24){
   changed++
   after.data[n]=203;after.data[n+1]=21;after.data[n+2]=63
  }else for(let k=0;k<3;k++)after.data[n+k]=180+after.data[n+k]*.29
 }
 ctx.putImageData(after,0,0)
 return {canvas,changed}
}
