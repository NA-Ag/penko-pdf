import {useEffect,useState} from 'react'
import type {PDFDocument} from 'pdf-lib'
import {Button,Check,Field,Select,useLive} from '../components/ui'
import {output} from '../documents'
import {t} from '../language'
import {close,getState,show} from '../store'
import {Cancel} from './Messages'

interface FormField{name:string;kind:'line'|'paragraph'|'check'|'choice';original:string;options:string[];max?:number;apply:(value:string)=>void}
export function fillFields(){
 const {sources,pages}=getState()
 const untouched=sources.length===1&&pages.length===sources[0].doc.numPages&&pages.every((p,i)=>p.num===i+1&&!p.angle&&!p.marks.length)
 show(t('Fill form','Rellenar formulario'),untouched?<FillForm/>:<>
  <p>{t('Open one original PDF without page changes or marks. Fill it first, then reopen your saved copy to annotate.','Abre un solo PDF original sin cambios de página ni marcas. Rellénalo primero y vuelve a abrir la copia para anotarla.')}</p><Cancel/>
 </>)
}
async function readForm(data:Uint8Array){
 const {PDFDict,PDFName,PDFSignature,PDFTextField,PDFCheckBox,PDFDropdown,PDFRadioGroup}=PDFLib
 const pdf=await PDFLib.PDFDocument.load(data.slice(),{updateMetadata:false})
 if(pdf.catalog.lookupMaybe(PDFName.of('AcroForm'),PDFDict)?.has(PDFName.of('XFA')))throw Error()
 const all=pdf.getForm().getFields(),fields:FormField[]=[]
 if(all.length>500||all.some(f=>f instanceof PDFSignature))throw Error()
 for(const field of all){
  if(field.isReadOnly())continue
  const name=field.getName()
  if(field instanceof PDFTextField&&!field.isPassword())fields.push({name,kind:field.isMultiline()?'paragraph':'line',original:field.getText()||'',options:[],max:field.getMaxLength()||10000,apply:v=>field.setText(v)})
  else if(field instanceof PDFCheckBox)fields.push({name,kind:'check',original:field.isChecked()?'on':'',options:[],apply:v=>v?field.check():field.uncheck()})
  else if(field instanceof PDFDropdown||field instanceof PDFRadioGroup)fields.push({name,kind:'choice',original:[field.getSelected()].flat()[0]||'',options:field.getOptions(),apply:v=>v?field.select(v):field.clear()})
 }
 return {pdf,fields}
}
function FillForm(){
 const live=useLive(),[form,setForm]=useState<{pdf:PDFDocument;fields:FormField[]}|null>(null)
 const [values,setValues]=useState<string[]>([]),[status,setStatus]=useState<'loading'|'ready'|'unsupported'|'invalid'>('loading'),[saving,setSaving]=useState(false)
 useEffect(()=>{
  readForm(getState().sources[0].data).then(result=>{
   if(!live())return
   setForm(result);setValues(result.fields.map(f=>f.original));setStatus('ready')
  }).catch(()=>{if(live())setStatus('unsupported')})
 },[live])
 async function save(){
  if(!form)return
  setSaving(true)
  try{
   // A checkbox is always written, as an unticked box may have no stored state yet.
   form.fields.forEach((f,i)=>{if(f.kind==='check'||values[i]!==f.original)f.apply(values[i])})
   const bytes=await form.pdf.save() as Uint8Array<ArrayBuffer>
   if(live()){output(new Blob([bytes],{type:'application/pdf'}),'pdf',getState().title+'-form');close()}
  }catch{setSaving(false);setStatus('invalid')}
 }
 const messages={
  loading:t('Loading fields…','Cargando campos…'),
  ready:form?.fields.length?t('Download a separate unencrypted, unsigned form. The full original PDF and its embedded content are retained. Review values before sharing.','Descarga un formulario aparte sin cifrar ni firmar. Se conserva todo el PDF original y su contenido incrustado. Revisa los valores antes de compartir.'):t('No supported editable fields.','No hay campos editables compatibles.'),
  unsupported:t('Unsupported form. Protected, signed and XFA documents cannot be filled here.','Formulario no compatible. No se admiten documentos protegidos, firmados o XFA.'),
  invalid:t('Check field lengths and characters. Some fonts cannot encode all characters.','Revisa la longitud y los caracteres. Algunas fuentes no admiten todos los caracteres.')
 }
 return <>
  <p>{messages[status]}</p>
  {form?.fields.map((f,i)=>{
   const change=(v:string)=>setValues(values.with(i,v))
   if(f.kind==='check')return <Check key={i} label={f.name} checked={!!values[i]} onChange={on=>change(on?'on':'')}/>
   if(f.kind==='choice')return <Select key={i} label={f.name} value={values[i]} onChange={change} options={[['','—'],...[...new Set(f.options)].map((s):[string,string]=>[s,s])]}/>
   if(f.kind==='paragraph')return <label key={i}>{f.name}<textarea value={values[i]} maxLength={f.max} onChange={e=>change(e.target.value)}/></label>
   return <Field key={i} label={f.name} value={values[i]} maxLength={f.max} onChange={change}/>
  })}
  {!!form?.fields.length&&<Button className="primary" disabled={saving} onClick={()=>void save()}>{t('Download filled PDF','Descargar PDF rellenado')}</Button>}
  <Cancel/>
 </>
}
