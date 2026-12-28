import {engineSource,workerSource} from 'virtual:engines'

// The parts of PDF.js 4.0.379 that the app uses.
export type Matrix=[number,number,number,number,number,number]
export interface Viewport{width:number;height:number;scale:number;transform:Matrix}
export interface TextContent{items:{str?:string;hasEOL?:boolean;transform:Matrix;width:number}[]}
export interface PDFPage{
 rotate:number
 getViewport(options:{scale:number;rotation:number}):Viewport
 render(options:{canvasContext:CanvasRenderingContext2D;viewport:Viewport;background:string}):{promise:Promise<void>}
 getTextContent():Promise<TextContent>
 getAnnotations():Promise<{subtype?:string;rect?:number[];url?:string;dest?:string|unknown[]|null}[]>
 getOperatorList():Promise<{fnArray:number[];argsArray:unknown[][]}>
}
export interface OutlineNode{title:string;dest:string|unknown[]|null;items:OutlineNode[]}
export interface PDFDoc{
 numPages:number
 getPage(num:number):Promise<PDFPage>
 getOutline():Promise<OutlineNode[]|null>
 getDestination(name:string):Promise<unknown[]|null>
 getPageIndex(ref:unknown):Promise<number>
 destroy():Promise<void>
}
interface LoadingTask{promise:Promise<PDFDoc>;onPassword:((reply:(password:string)=>void,reason:number)=>void)|null;destroy():Promise<void>}
interface PDFJS{
 PDFWorker:new(options:{port:Worker})=>object
 getDocument(options:{data:Uint8Array;worker:object;isEvalSupported:boolean;enableXfa:boolean;useWorkerFetch:boolean;disableAutoFetch:boolean;maxImageSize:number}):LoadingTask
 renderTextLayer(options:{textContentSource:TextContent;container:HTMLElement;viewport:Viewport}):{promise:Promise<void>}
 OPS:{setTextRenderingMode:number}
 Util:{transform(a:Matrix,b:Matrix):Matrix}
}

let runtime:Promise<{pdf:PDFJS;worker:object}>|null=null
async function start(){
 const url=(source:string)=>URL.createObjectURL(new Blob([source],{type:'text/javascript'}))
 const core=url(engineSource),worker=url(workerSource)
 const pdf:PDFJS=await import(/* @vite-ignore */ core)
 URL.revokeObjectURL(core)
 const port=new Worker(worker)
 await new Promise<void>((resolve,reject)=>{
  const timeout=setTimeout(()=>{port.terminate();reject(Error())},15000)
  port.addEventListener('message',()=>{clearTimeout(timeout);resolve()},{once:true})
  port.onerror=()=>{clearTimeout(timeout);reject(Error())}
 })
 URL.revokeObjectURL(worker)
 return {pdf,worker:new pdf.PDFWorker({port})}
}
/** Starts PDF.js once, from the copy inside this file. A failed start can be retried. */
export function engine(){
 return runtime??=start().catch(e=>{runtime=null;throw e})
}
