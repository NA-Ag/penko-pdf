import {memo,useCallback,useEffect,useRef,useState} from 'react'
import {Button,Field,Select,useLive} from '../components/ui'
import {output,positionedText} from '../documents'
import {t} from '../language'
import {csvRows,redacted,selectedPages,tableRows,type TextItem} from '../model'
import {show,useStore} from '../store'
import {Cancel} from './Messages'

interface TableRow{on:boolean;cells:string[]}
const RowEditor=memo(function RowEditor({row,index,change}:{row:TableRow;index:number;change:(i:number,row:TableRow)=>void}){
 return <tr>
  <th><input type="checkbox" checked={row.on} aria-label={t('Include row ','Incluir fila ')+(index+1)} onChange={e=>change(index,{...row,on:e.target.checked})}/></th>
  {row.cells.map((value,j)=><td key={j}><input value={value} aria-label={(index+1)+' / '+(j+1)} onChange={e=>change(index,{...row,cells:row.cells.with(j,e.target.value)})}/></td>)}
 </tr>
})
export const extractTable=()=>show(t('Extract table','Extraer tabla'),<ExtractTable/>)
function ExtractTable(){
 const {pages,sources,at,title}=useStore(),live=useLive(),tolerance=useRef<HTMLInputElement>(null)
 const [range,setRange]=useState(String(at+1)),[gap,setGap]=useState('16'),[sep,setSep]=useState(',')
 const [rows,setRows]=useState<TableRow[]>([]),[status,setStatus]=useState(''),[busy,setBusy]=useState(false),[stale,setStale]=useState(true)
 const change=useCallback((i:number,row:TableRow)=>setRows(old=>old.with(i,row)),[])
 async function build(){
  setBusy(true);setStale(true);setRows([])
  try{
   if(!gap||!tolerance.current?.checkValidity())throw Error()
   const items:TextItem[]=[]
   let skipped=0
   for(const i of selectedPages(range,pages.length)){
    if(!live())return
    const page=pages[i],cells=redacted(page)?[]:(await positionedText(page,sources[page.src])).filter(a=>a.dx>0&&Math.abs(a.dy)<1)
    if(!cells.length)skipped++
    for(const cell of cells)items.push({...cell,y:cell.y+i*15000})
    if(items.length>10000)throw Error()
   }
   if(!live())return
   const result=tableRows(items,+gap)
   setRows(result.map(cells=>({on:true,cells})));setStale(!result.length)
   setStatus(result.length+' × '+(result[0]?.length||0)+t(' · Skipped pages ',' · Páginas omitidas ')+skipped)
  }catch{if(live())setStatus(t('Check the range and tolerance or select fewer pages.','Revisa las páginas y la tolerancia o selecciona menos páginas.'))}
  finally{if(live())setBusy(false)}
 }
 useEffect(()=>void build(),[])
 function save(){
  const chosen=rows.filter(r=>r.on).map(r=>r.cells)
  if(chosen.length)output(new Blob([csvRows(chosen,sep)],{type:'text/csv;charset=utf-8'}),'csv',title)
 }
 return <>
  <Field label={t('Pages','Páginas')} disabled={busy} value={range} onChange={v=>{setRange(v);setStale(true)}}/>
  <Field ref={tolerance} label={t('Column tolerance (pt)','Tolerancia de columna (pt)')} type="number" min={1} max={200} disabled={busy} value={gap} onChange={v=>{setGap(v);setStale(true)}}/>
  <Select label={t('CSV separator','Separador CSV')} value={sep} onChange={setSep} options={[[',',','],[';',';']]}/>
  <small>{t('Horizontal text only. Increase tolerance to merge nearby columns. Edit cells and uncheck unwanted rows. Rebuilding resets edits.','Solo texto horizontal. Aumenta la tolerancia para juntar columnas cercanas. Edita celdas y desmarca filas para excluirlas. Reconstruir descarta cambios.')}</small>
  <Button disabled={busy} onClick={()=>void build()}>{t('Build preview','Crear vista previa')}</Button>
  <small>{status}</small>
  <div className="tablePreview">{!!rows.length&&<table><tbody>{rows.map((row,i)=><RowEditor key={i} row={row} index={i} change={change}/>)}</tbody></table>}</div>
  <Button className="primary" disabled={busy||stale} onClick={save}>{t('Download CSV','Descargar CSV')}</Button>
  <Cancel/>
 </>
}
