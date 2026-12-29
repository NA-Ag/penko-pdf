import {createHash} from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import react from '@vitejs/plugin-react'
import {defineConfig,type Plugin,type Rollup} from 'vite'
import {website} from './website'

const local=(name:string)=>path.resolve(import.meta.dirname,name)
const read=(name:string)=>fs.readFileSync(local(name),'utf8')
const policy="default-src 'none'; script-src 'wasm-unsafe-eval' 'unsafe-inline' blob:; style-src 'unsafe-inline'; img-src data: blob:; worker-src 'self' blob:; font-src blob: data:; connect-src data:; object-src 'none'; form-action 'none'; base-uri 'none'"
const libraries=['vendor/ocr/tesseract.min.js','vendor/dist/pdf-lib.min.js','vendor/jspdf/dist/jspdf.umd.min.js']

/** Stops the build if a library file is not the one this change was written for. */
function patch(source:string,from:string|RegExp,to:string){
 const result=source.replace(from,to)
 if(result===source)throw Error('A file in vendor/ has changed')
 return result
}
function notices(){
 const ocr=(name:string)=>read('vendor/ocr/'+name),licence=read('vendor/LICENSE.md')
 return [
  'Tesseract.js 6.0.1 (worker modified to initialize local language objects by code) / Tesseract.js-core 6.0.0',
  ocr('LICENSE.md'),ocr('LICENSE-core'),ocr('worker.min.js.LICENSE.txt'),ocr('tesseract.min.js.LICENSE.txt'),
  '@tesseract.js-data/eng and spa 1.0.0 · Balearica, jeromewu · MIT (package), Tesseract language data Apache-2.0',
  licence.slice(licence.indexOf('Permission is hereby'))
 ].join('\n')+'\n'+'PDF.js 4.0.379 · Mozilla · Modified worker bundle (removed trailing module export for standalone use)\n'+read('vendor/pdfjs/LICENSE')+'\n\njsPDF 4.2.1\n'+read('vendor/jspdf/LICENSE')+'\n\npdf-lib 1.17.1\n'+licence
}
/** Program text for the local PDF and recognition workers. */
function engines():Plugin{
 return {
  name:'penko-engines',
  resolveId:name=>name==='virtual:engines'?'\0engines':null,
  load(name){
   if(name!=='\0engines')return null
   const model=(language:string)=>fs.readFileSync(local('vendor/ocr/'+language+'.gz')).toString('base64')
   const values={
    engineSource:read('vendor/pdfjs/build/pdf.min.mjs'),
    // The app starts a classic worker from this text, so the final module export has to go.
    workerSource:patch(read('vendor/pdfjs/build/pdf.worker.min.mjs'),/export\{\w+ as WorkerMessageHandler\};\s*$/,''),
    ocrWorker:read('vendor/ocr/core.js')+'\n;'+patch(read('vendor/ocr/worker.min.js'),'t?t:t.data})).join("+")','t?t:t.code})).join("+")'),
    ocrModels:{eng:model('eng'),spa:model('spa')},
    notices:notices()
   }
   return Object.entries(values).map(([key,value])=>'export const '+key+'='+JSON.stringify(value)).join('\n')
  },
  transformIndexHtml:{order:'pre',handler:(_,context)=>context.server?libraries.map(src=>({tag:'script',attrs:{src:'/'+src},injectTo:'head' as const})):[]}
 }
}
/** Lets the page run only the scripts it was built with, each named by its hash. */
function lock(source:string){
 const html=source.replace(/\r\n?/g,'\n')
 const hashes=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(([,code])=>"'sha256-"+createHash('sha256').update(code).digest('base64')+"'")
 return html.replace(/(script-src [^;"]*)'unsafe-inline'/,(_,rule:string)=>rule+hashes.join(' '))
}
/** One HTML file with everything inside, so it opens from disk and works offline. */
function page(code:string,css:string){
 const icon='data:image/svg+xml;base64,'+fs.readFileSync(local('src/icon.svg')).toString('base64')
 const inline=(source:string)=>'<script>'+source.replace(/<\/(script)/gi,'<\\/$1')+'</script>'
 return lock('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="'+policy+'"><title>Penko PDF</title><link rel="icon" href="'+icon+'"><style>'+css+'</style></head><body spellcheck="false" translate="no"><div id="root"></div>'+inline(libraries.map(read).join('\n;'))+inline(code.replace(/<!--/g,'<\\!--'))+'</body></html>')
}
function singleFile():Plugin{
 return {
  name:'penko-single-file',apply:'build',enforce:'post',
  generateBundle(_,bundle){
   const files=Object.values(bundle)
   const {code}=files.find((f):f is Rollup.OutputChunk=>f.type==='chunk'&&f.isEntry)!
   const css=files.filter((f):f is Rollup.OutputAsset=>f.type==='asset'&&f.fileName.endsWith('.css')).map(f=>f.source).join('')
   const source=page(code,css)
   for(const name of Object.keys(bundle))delete bundle[name]
   for(const fileName of ['index.html','Penko-PDF.html'])this.emitFile({type:'asset',fileName,source:fileName==='index.html'?website(source):source})
   this.emitFile({type:'asset',fileName:'NOTICES.txt',source:notices()})
  }
 }
}
export default defineConfig({
 plugins:[react(),engines(),singleFile()],
 build:{rollupOptions:{output:{format:'iife'}},chunkSizeWarningLimit:20000},
 server:{port:3111}
})
