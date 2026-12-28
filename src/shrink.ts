import type {PDFDocument} from 'pdf-lib'
import {context,newCanvas,release,toBlob} from './paint'

/** Undoes the row filters that PNG-like pictures use. */
export function unfilter(d:Uint8Array,w:number,h:number,n:number){
 const row=w*n,out=new Uint8Array(row*h)
 for(let y=0,p=0;y<h;y++){
  const kind=d[p++],o=y*row
  for(let x=0;x<row;x++,p++){
   const a=x>=n?out[o+x-n]:0,b=y?out[o+x-row]:0,c=x>=n&&y?out[o+x-row-n]:0
   let add=0
   if(kind===1)add=a
   else if(kind===2)add=b
   else if(kind===3)add=a+b>>1
   else if(kind===4){const e=a+b-c,i=Math.abs(e-a),j=Math.abs(e-b),k=Math.abs(e-c);add=i<=j&&i<=k?a:j<=k?b:c}
   else if(kind)throw Error()
   out[o+x]=d[p]+add
  }
 }
 return out
}
/** Makes large pictures smaller and leaves text and drawings alone. Unusual pictures stay as they are. */
export async function shrinkPictures(out:PDFDocument,live:()=>boolean,side=1400,quality=.68){
 const {PDFArray,PDFDict,PDFName,PDFNumber,PDFRawStream}=PDFLib,name=PDFName.of
 for(const [ref,s] of out.context.enumerateIndirectObjects()){
  if(!live())return
  if(!(s instanceof PDFRawStream)||s.dict.lookup(name('Subtype'))!==name('Image')||s.contents.length<20000)continue
  try{
   const d=s.dict,number=(k:string)=>d.lookupMaybe(name(k),PDFNumber)?.asNumber()??0,w=number('Width'),h=number('Height')
   const single=(v:unknown)=>v instanceof PDFArray&&v.size()===1?v.lookup(0):v,filter=String(single(d.lookup(name('Filter'))))
   const space=d.lookup(name('ColorSpace')),profile=space instanceof PDFArray&&space.lookup(0)===name('ICCBased')?space.lookup(1):null
   const n=space===name('DeviceRGB')?3:space===name('DeviceGray')?1:profile instanceof PDFRawStream?profile.dict.lookupMaybe(name('N'),PDFNumber)?.asNumber()??0:0
   if(![1,3].includes(n)||number('BitsPerComponent')!==8||w*h<40000||w*h>60000000||d.has(name('Decode'))||d.lookup(name('Mask')) instanceof PDFArray)continue
   let picture:ImageBitmap
   if(filter==='/DCTDecode')picture=await createImageBitmap(new Blob([s.contents as Uint8Array<ArrayBuffer>],{type:'image/jpeg'}))
   else if(filter==='/FlateDecode'){
    const parms=single(d.lookup(name('DecodeParms'))),predictor=parms instanceof PDFDict?parms.lookupMaybe(name('Predictor'),PDFNumber)?.asNumber()??1:1
    let raw=PDFLib.decodePDFRawStream(s).decode()
    if(predictor>=10)raw=unfilter(raw,w,h,n);else if(predictor!==1)continue
    if(raw.length<w*h*n)continue
    const im=new ImageData(w,h)
    for(let i=0;i<w*h;i++){for(let k=0;k<3;k++)im.data[4*i+k]=raw[i*n+(n===3?k:0)];im.data[4*i+3]=255}
    picture=await createImageBitmap(im)
   }else continue
   const scale=Math.min(1,side/Math.max(w,h)),c=newCanvas(Math.max(1,Math.round(w*scale)),Math.max(1,Math.round(h*scale))),g=context(c)
   g.imageSmoothingQuality='high';g.drawImage(picture,0,0,c.width,c.height);picture.close()
   const bytes=new Uint8Array(await (await toBlob(c,'image/jpeg',quality)).arrayBuffer()),size=[c.width,c.height];release(c)
   if(bytes.length>s.contents.length*.9)continue
   const next=d.clone(out.context)
   next.delete(name('DecodeParms'));next.set(name('Filter'),name('DCTDecode'));next.set(name('ColorSpace'),name('DeviceRGB'));next.set(name('BitsPerComponent'),PDFNumber.of(8))
   next.set(name('Width'),PDFNumber.of(size[0]));next.set(name('Height'),PDFNumber.of(size[1]));next.set(name('Length'),PDFNumber.of(bytes.length))
   out.context.assign(ref,PDFRawStream.of(next,bytes))
  }catch{/* Left as it was. */}
 }
}
