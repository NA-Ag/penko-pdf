import {useEffect} from 'react'
import {choose,openFiles,sourceChosen} from './actions'
import {FileRail,Drawer,Header,ToolRail} from './components/Rails'
import {PageView} from './components/PageView'
import {SidePanel} from './components/SidePanel'
import {TopBar} from './components/TopBar'
import {Button,Logo,Modal,Row} from './components/ui'
import {sample} from './documents'
import {exportChoice} from './dialogs/Export'
import {library} from './dialogs/Settings'
import {spanish,t,useLanguage} from './language'
import {PrivatePanel} from './private/PrivatePanel'
import {safeToClose} from './saving/autosave'
import {keepPreferences} from './saving/preferences'
import {SaveNotice,SaveStatus} from './saving/SavedFiles'
import {printPages} from './print'
import {scrollBy,zoomAt} from './view'
import {shortcuts} from './dialogs/Shortcuts'
import {close,closeSides,findText,getState,go,historyStep,removePicked,restorePanel,set,toggleFocus,useStore,wide,workArea} from './store'

const dialogOpen=()=>!!document.querySelector('dialog[open]')
function keys(e:KeyboardEvent){
 if(dialogOpen())return
 const {pages,at,mode,focus}=getState(),command=e.ctrlKey||e.metaKey,some=pages.length>0
 if(e.key==='Escape'){
  if(focus)toggleFocus()
  else if(mode!=='move')set({mode:'move',placement:null})
  else closeSides()
 }
 if(some&&command&&e.key==='f'){e.preventDefault();return findText()}
 if(some&&e.key==='F8'){e.preventDefault();return toggleFocus()}
 if(e.target instanceof Element&&e.target.matches('input,textarea'))return
 if(command){
  const run=(fn:()=>unknown)=>{e.preventDefault();fn()}
  switch(e.key.toLowerCase()){
   case 's':return run(exportChoice)
   case 'o':return run(choose)
   case 'z':return run(()=>historyStep(!e.shiftKey))
   case 'y':return run(()=>historyStep(false))
   case 'p':return some?run(printPages):undefined
   case '/':return run(shortcuts)
   case '=':case '+':return some?run(()=>zoomAt(1.25)):undefined
   case '-':return some?run(()=>zoomAt(.8)):undefined
   case '0':return some?run(()=>set({fit:true,span:false})):undefined
   case '1':return some?run(()=>zoomAt('actual')):undefined
   case '2':return some?run(()=>set({fit:true,span:true})):undefined
  }
 }else if(some&&(e.key==='Delete'||e.key==='Backspace')){if(removePicked())e.preventDefault()}
 else if(some&&!e.altKey&&(e.key==='PageDown'||e.key==='PageUp'||e.key==='ArrowDown'||e.key==='ArrowUp'||e.key===' '&&!(e.target instanceof Element&&e.target.closest('button,summary')))){
  e.preventDefault();const back=e.key==='PageUp'||e.key==='ArrowUp'||e.key===' '&&e.shiftKey
  scrollBy((e.key.startsWith('Arrow')?.12:.9)*(back?-1:1))
 }else if(mode==='move'){
  if(e.key==='Home')go(0)
  if(e.key==='End')go(pages.length-1)
  if(e.key==='ArrowLeft')go(at-1)
  if(e.key==='ArrowRight')go(at+1)
 }
}
function useWindow(){
 useEffect(()=>{
  const over=(e:DragEvent)=>e.preventDefault()
  const drop=(e:DragEvent)=>{
   e.preventDefault()
   if(!dialogOpen())void openFiles([...e.dataTransfer?.files||[]],true)
  }
  const outside=(e:Event)=>{if(e.target instanceof Element&&!e.target.closest('nav,#drawer,header,aside,dialog'))closeSides()}
  window.onbeforeunload=e=>{if(getState().dirty&&!safeToClose()){e.preventDefault();e.returnValue=true}}
  window.addEventListener('keydown',keys)
  window.addEventListener('dragover',over)
  window.addEventListener('drop',drop)
  window.addEventListener('pointerdown',outside)
  wide.addEventListener('change',restorePanel)
  return()=>{
   window.onbeforeunload=null
   window.removeEventListener('keydown',keys)
   window.removeEventListener('dragover',over)
   window.removeEventListener('drop',drop)
   window.removeEventListener('pointerdown',outside)
   wide.removeEventListener('change',restorePanel)
  }
 },[])
}
function Welcome(){
 return <section className="hero appear">
  <div className="paperArt"><Logo/></div>
  <h1>Penko PDF</h1>
  <p>{t('Read, mark up and rearrange your PDFs.','Lee, anota y reorganiza tus PDF.')}</p>
  <div className="zone">
   <Button className="primary" onClick={()=>choose()}>{t('Open PDF','Abrir PDF')}</Button>
   <small>{t('or drop PDFs and pictures here to combine them','o arrastra aquí PDF e imágenes para combinarlos')}</small>
  </div>
  <Row>
   <Button onClick={()=>void openFiles([sample()],false,'template')}>{t('Try an example','Probar un ejemplo')}</Button>
   <Button onClick={library}>{t('Open private project','Abrir proyecto privado')}</Button>
  </Row>
 </section>
}
export function App(){
 useLanguage();useWindow()
 const s=useStore(),{pages,at,dialog}=s,any=pages.length>0,open=s.panel&&any
 useEffect(()=>keepPreferences({dark:s.dark,spanish:spanish()}))
 useEffect(()=>{document.documentElement.classList.toggle('dark',s.dark)},[s.dark])
 return <>
  <div className={['app',!open&&'collapsed',s.menu&&'menuOpen',s.focus&&'readingOnly'].filter(Boolean).join(' ')}>
   <Header/><FileRail/><Drawer/>
   <main>
    <TopBar/>
    <section id="work" ref={workArea}>{any?<PageView/>:<Welcome/>}</section>
    <footer>{any&&<SaveStatus dirty={s.dirty}/>}{any?s.title+'   /   '+(at+1)+' '+t('of','de')+' '+pages.length+'    ·    '+pages[at].marks.length+' '+t('marks','marcas'):t('Local processing · No uploads','Procesamiento local · Sin subidas')}</footer>
   </main>
   <ToolRail open={open}/>
   <SidePanel open={open}/>
  </div>
  {dialog&&<Modal id="box" className={dialog.className} blocked={dialog.blocked} onCancel={()=>{close();dialog.onCancel?.()}}>
   <h2>{dialog.title}</h2><div id="form" key={dialog.id}>{dialog.body}</div>
  </Modal>}
  <input id="source" type="file" accept=".pdf,application/pdf,image/png,image/jpeg,image/webp,image/gif,image/bmp,image/avif" multiple hidden onChange={e=>{
   const files=[...e.target.files||[]]
   e.target.value='';sourceChosen(files)
  }}/>
  <PrivatePanel/><SaveNotice/>
 </>
}
