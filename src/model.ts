export type Point=[number,number]
export type Tool='ink'|'highlight'|'box'|'text'|'redact'|'field'|'stamp'|'image'|'signature'|'watermark'
interface MarkBase{color:string;points:Point[];angle:number;size:number}
export type FieldType='text'|'check'
export type MarkKind=
 |{kind:'ink'|'highlight'|'box'|'redact'}
 |{kind:'text'|'stamp'|'watermark';text:string}
 |{kind:'field';label:string;type:FieldType}
 |{kind:'image';data:string;ratio:number}
 |{kind:'signature';strokes:Point[][]}
export type Mark=MarkBase&MarkKind
export interface PageEntry{src:number;num:number;angle:number;marks:Mark[];bookmark?:string}
export interface OutlineEntry{num:number;depth:number;name:string}
export interface TextItem{text:string;x:number;y:number;dx:number;dy:number}

export function selectedPages(text:string,total:number):number[]{
 const list:number[]=[]
 for(const part of text.split(',')){
  const m=part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/)
  if(!m)throw Error('range')
  const a=Number(m[1]),b=Number(m[2]||a)
  if(a<1||b<a||b>total||list.length+b-a+1>1000)throw Error('range')
  for(let i=a;i<=b;i++)list.push(i-1)
 }
 return [...new Set(list)]
}
export function tryPages(text:string,total:number):number[]|null{
 try{return selectedPages(text,total)}catch{return null}
}
export function rotatePage(p:PageEntry):PageEntry{
 return {...p,angle:(p.angle+90)%360,marks:p.marks.map(a=>({...a,points:a.points.map(([x,y]):Point=>[1-y,x]),angle:(a.angle+90)%360}))}
}
export function pageEntry(src:number,num:number):PageEntry{return {src,num,angle:0,marks:[]}}

const kinds:Tool[]=['ink','highlight','box','text','redact','field','stamp','image','signature','watermark']
const isPoint=(p:unknown):p is Point=>Array.isArray(p)&&p.length===2&&p.every(n=>Number.isFinite(n)&&n>=0&&n<=1)
function validMark(a:Mark):boolean{
 if(!kinds.includes(a.kind)||![0,90,180,270].includes(a.angle)||!/^#[a-f0-9]{6}$/i.test(a.color))return false
 if(!Number.isFinite(a.size)||a.size<1||a.size>80)return false
 if(!Array.isArray(a.points)||!a.points.length||a.points.length>10000||!a.points.every(isPoint))return false
 if((a.kind==='redact'||a.kind==='field')&&a.points.length!==2)return false
 if(a.kind==='field')return ['text','check'].includes(a.type)&&typeof a.label==='string'&&!!a.label&&a.label.length<=80
 if(a.kind==='image')return typeof a.data==='string'&&a.data.length<=8000000&&/^data:image\/png;base64,[a-zA-Z0-9+/]+=*$/.test(a.data)&&Number.isFinite(a.ratio)&&a.ratio>0&&a.ratio<=1600
 if(a.kind==='signature')return Array.isArray(a.strokes)&&a.strokes.length<=100&&a.strokes.every(s=>Array.isArray(s)&&s.length<=2000&&s.every(isPoint))
 if(a.kind==='text'||a.kind==='stamp'||a.kind==='watermark')return typeof a.text==='string'&&a.text.length<=2000
 return true
}
/** Checks pages read from a saved project before they are used. */
export function checkPages(input:unknown,sources:{doc:{numPages:number}}[]):PageEntry[]{
 if(!Array.isArray(input)||!input.length||input.length>1000)throw Error()
 const pages=input as PageEntry[]
 for(const p of pages){
  if(p.bookmark!==undefined&&(typeof p.bookmark!=='string'||p.bookmark.length>120))throw Error()
  if(!Number.isInteger(p.src)||!sources[p.src]||!Number.isInteger(p.num)||p.num<1||p.num>sources[p.src].doc.numPages)throw Error()
  if(![0,90,180,270].includes(p.angle)||!Array.isArray(p.marks)||p.marks.length>1000||!p.marks.every(validMark))throw Error()
 }
 return pages
}

// Original outline boundaries remain in source order. Extract surviving pages
// in the order chosen by the reader, even after merging or duplicating pages.
export function chapterPages(layout:PageEntry[],src:number,outline:Pick<OutlineEntry,'num'|'depth'>[],index:number):number[]{
 const start=outline[index]
 let end=Infinity
 for(let i=index+1;i<outline.length;i++){
  const next=outline[i]
  if(next.depth<=start.depth&&next.num>start.num){end=next.num;break}
 }
 return layout.flatMap((p,i)=>p.src===src&&p.num>=start.num&&p.num<end?[i+1]:[])
}
/** Redactions are painted last so no later mark can sit above them. */
export function orderedMarks<T extends {kind:string}>(p:{marks:T[]}):T[]{return [...p.marks.filter(a=>a.kind!=='redact'),...p.marks.filter(a=>a.kind==='redact')]}
export const redacted=(p:PageEntry)=>p.marks.some(a=>a.kind==='redact')
export const markText=(a:Mark)=>a.kind==='text'||a.kind==='stamp'?a.text:''

export function tableRows(items:TextItem[],tolerance:number):string[][]{
 const rows:TextItem[][]=[],anchors:number[]=[]
 for(const item of items.filter(a=>a.dx>0&&Math.abs(a.dy)<1).sort((a,b)=>a.y-b.y)){
  if(!rows.length||item.y-rows.at(-1)![0].y>3)rows.push([])
  rows.at(-1)!.push(item)
 }
 for(const row of rows)for(const {x} of row){
  if(!anchors.some(a=>Math.abs(x-a)<=tolerance))anchors.push(x)
  if(anchors.length>80||anchors.length*rows.length>5000)throw Error()
 }
 anchors.sort((a,b)=>a-b)
 return rows.map(row=>{
  const cells=anchors.map(()=>'')
  for(const {x,text} of row.sort((a,b)=>a.x-b.x)){
   const i=anchors.reduce((best,a,j)=>Math.abs(x-a)<Math.abs(x-anchors[best])?j:best,0)
   cells[i]=(cells[i]+' '+text).trim()
  }
  return cells
 })
}
export function csvRows(rows:string[][],sep:string):string{
 return '\ufeff'+rows.map(row=>row.map(text=>{
  if(/^[\s\u0000-\u001f]*[=+@-]/.test(text)&&!/^[-+]\d+([.,]\d+)?$/.test(text))text="'"+text
  return '"'+text.replaceAll('"','""')+'"'
 }).join(sep)).join('\r\n')
}
