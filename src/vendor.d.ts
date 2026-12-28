// The parts of the bundled browser libraries that the app uses. They load as globals.
declare const PDFLib:typeof import('pdf-lib')

interface JsPDF{
 addPage(size?:[number,number],orientation?:'landscape'|'portrait'):JsPDF
 addImage(data:string,format:'JPEG',x:number,y:number,w:number,h:number,alias?:string):JsPDF
 setFontSize(size:number):JsPDF
 setFont(name:string,style:string):JsPDF
 setTextColor(color:string):JsPDF
 setFillColor(color:string):JsPDF
 setDrawColor(color:string):JsPDF
 getTextWidth(text:string):number
 text(text:string,x:number,y:number,options?:{renderingMode?:'invisible';horizontalScale?:number}):JsPDF
 rect(x:number,y:number,w:number,h:number,style:'F'):JsPDF
 circle(x:number,y:number,r:number,style:'F'):JsPDF
 triangle(x1:number,y1:number,x2:number,y2:number,x3:number,y3:number,style:'F'):JsPDF
 line(x1:number,y1:number,x2:number,y2:number):JsPDF
 output(type:'blob'):Blob
 output(type:'arraybuffer'):ArrayBuffer
}
interface JsPDFOptions{unit:'pt';format:'a4'|[number,number];orientation?:'landscape'|'portrait';compress?:boolean}
declare const jspdf:{jsPDF:new(options?:JsPDFOptions)=>JsPDF}

interface OcrWord{text:string;bbox:{x0:number;y0:number;x1:number;y1:number}}
interface OcrPage{text:string;blocks:{paragraphs:{lines:{words:OcrWord[]}[]}[]}[]|null}
interface OcrWorker{
 recognize(image:HTMLCanvasElement,options:object,output:{text:boolean;blocks:boolean}):Promise<{data:OcrPage}>
 terminate():Promise<unknown>
}
declare const Tesseract:{createWorker(langs:{code:string;data:Uint8Array}[],mode:number,options:{workerPath:string;workerBlobURL:boolean;cacheMethod:string;errorHandler:()=>void}):Promise<OcrWorker>}
