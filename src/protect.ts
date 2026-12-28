import type {PDFObject} from 'pdf-lib'

type Bytes=Uint8Array<ArrayBuffer>
const join=(...list:Uint8Array[]):Bytes=>{const out=new Uint8Array(list.reduce((n,a)=>n+a.length,0));let at=0;for(const a of list){out.set(a,at);at+=a.length}return out}
const random=(n:number):Bytes=>crypto.getRandomValues(new Uint8Array(n))
const sha=async(bits:256|384|512,d:Bytes)=>new Uint8Array(await crypto.subtle.digest('SHA-'+bits,d))
const importKey=(k:Bytes)=>crypto.subtle.importKey('raw',k,'AES-CBC',false,['encrypt'])
/** AES without padding: the browser always adds a last block, which is left out. */
const plain=async(k:Bytes,iv:Bytes,d:Bytes)=>new Uint8Array(await crypto.subtle.encrypt({name:'AES-CBC',iv},await importKey(k),d)).slice(0,d.length)
/** The password hash of PDF 2.0, ISO 32000-2, algorithm 2.B. */
async function hash(password:Bytes,salt:Bytes,extra:Bytes){
 let key=await sha(256,join(password,salt,extra))
 for(let round=1;;round++){
  const part=join(password,key,extra),many=new Uint8Array(part.length*64)
  for(let i=0;i<64;i++)many.set(part,i*part.length)
  const e=await plain(key.slice(0,16),key.slice(16,32),many)
  key=await sha(([256,384,512] as const)[e.slice(0,16).reduce((n,v)=>n+v,0)%3],e)
  if(round>=64&&e.at(-1)!<=round-32)return key.slice(0,32)
 }
}
export const passwordBytes=(s:string):Bytes=>new TextEncoder().encode(s.normalize('NFKC')).slice(0,127)
/** Encrypts a finished PDF with AES-256. Whoever opens it needs the password. */
export async function protect(file:Uint8Array,password:string):Promise<Bytes>{
 const {PDFDocument,PDFArray,PDFDict,PDFHexString,PDFName,PDFNumber,PDFRawStream,PDFString}=PDFLib
 const doc=await PDFDocument.load(file,{updateMetadata:false}),{context}=doc,secret=random(32),key=await importKey(secret),word=passwordBytes(password)
 const lock=async(d:Bytes)=>{const iv=random(16);return join(iv,new Uint8Array(await crypto.subtle.encrypt({name:'AES-CBC',iv},key,d)))}
 const hex=(d:Uint8Array)=>PDFHexString.of(Array.from(d,v=>v.toString(16).padStart(2,'0')).join(''))
 async function strings(o:PDFObject|undefined):Promise<PDFObject|undefined>{
  if(o instanceof PDFString||o instanceof PDFHexString)return hex(await lock(o.asBytes() as Bytes))
  if(o instanceof PDFArray)for(let i=0;i<o.size();i++){const v=await strings(o.get(i));if(v)o.set(i,v)}
  if(o instanceof PDFDict)for(const [k,v] of o.entries()){const next=await strings(v);if(next)o.set(k,next)}
  return undefined
 }
 for(const [ref,o] of context.enumerateIndirectObjects()){
  if(o instanceof PDFRawStream){
   await strings(o.dict)
   const data=await lock(o.contents.slice() as Bytes);o.dict.set(PDFName.of('Length'),PDFNumber.of(data.length));context.assign(ref,PDFRawStream.of(o.dict,data))
  }else{const next=await strings(o);if(next)context.assign(ref,next)}
 }
 const none=new Uint8Array(0),zero=new Uint8Array(16),salts=[0,1,2,3].map(()=>random(8))
 const U=join(await hash(word,salts[0],none),salts[0],salts[1]),UE=await plain(await hash(word,salts[1],none),zero,secret)
 const O=join(await hash(word,salts[2],U),salts[2],salts[3]),OE=await plain(await hash(word,salts[3],U),zero,secret)
 const perms=join(Uint8Array.of(252,255,255,255,255,255,255,255,84,97,100,98),random(4))
 context.trailerInfo.Encrypt=context.register(context.obj({Filter:'Standard',V:5,R:6,Length:256,P:-4,U:hex(U),UE:hex(UE),O:hex(O),OE:hex(OE),Perms:hex(await plain(secret,zero,perms)),
  CF:{StdCF:{CFM:'AESV3',AuthEvent:'DocOpen',Length:32}},StmF:'StdCF',StrF:'StdCF'}))
 const id=random(16);context.trailerInfo.ID=context.obj([hex(id),hex(id)])
 return await doc.save({useObjectStreams:false,updateFieldAppearances:false,addDefaultPage:false}) as Bytes
}
