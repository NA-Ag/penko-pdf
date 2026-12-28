import {useEffect,useState} from 'react'
import {useLive} from './components/ui'
import {Cancel} from './dialogs/Messages'
import {renderPage} from './documents'
import {t} from './language'
import {release,toBlob} from './paint'
import {close,closeSides,failure,getState,show} from './store'

let finish=()=>{}
/** Prints the pages with their marks. */
export function printPages(){
 closeSides()
 if(getState().pages.length)show(t('Preparing to print','Preparando la impresión'),<Printing/>)
}
function Printing(){
 const {pages,sources}=getState(),[done,setDone]=useState(0),live=useLive()
 useEffect(()=>{
  async function run(){
   finish()
   const box=document.createElement('div'),urls:string[]=[],style=document.createElement('style')
   const clean=()=>{box.remove();style.remove();for(const u of urls)URL.revokeObjectURL(u);window.removeEventListener('afterprint',clean);finish=()=>{}}
   try{
    if(pages.length>300)throw Error()
    box.id='printed'
    for(const [i,p] of pages.entries()){
     const {c,w,h}=await renderPage(p,sources[p.src],2.5)
     if(!live())return clean()
     if(!i)style.textContent='@page{size:'+w+'pt '+h+'pt;margin:0}'
     const img=new Image(),url=URL.createObjectURL(await toBlob(c,'image/jpeg',.92));release(c);urls.push(url)
     img.src=url;img.alt='';await img.decode();box.append(img);setDone(i+1)
    }
    if(!live())return clean()
    document.head.append(style);document.body.append(box);close();finish=clean
    window.addEventListener('afterprint',clean);setTimeout(()=>window.print(),60)
   }catch{clean();if(live())failure()}
  }
  void run()
 },[])
 return <><progress max={pages.length} value={done}/><Cancel/></>
}
