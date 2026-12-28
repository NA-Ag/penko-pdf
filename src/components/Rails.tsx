import {Mascot} from './Mascot'
import {SavedFiles} from '../saving/SavedFiles'
import {askDiscard,choose,closeDocument,replace} from '../actions'
import {exportChoice} from '../dialogs/Export'
import {library,settings} from '../dialogs/Settings'
import type {IconName} from '../icons'
import {spanish,t} from '../language'
import {closeSides,historyStep,set,setPanel,useStore,type Tab} from '../store'
import {Button,Logo,RailButton,Row,usePresence} from './ui'

const save=()=>exportChoice()
export const tabs=():[Tab,string,IconName][]=>[['pages',t('Pages','Páginas'),'templates'],['find',t('Search','Buscar'),'find'],['notes',t('Marks','Marcas'),'review'],['info',t('Details','Detalles'),'files']]

export function Header(){
 const {pages,menu}=useStore()
 return <header>
  <Button id="menu" aria-label={t('Menu','Menú')} aria-expanded={menu} onClick={()=>menu?closeSides():set({menu:true,panel:false})}>☰</Button>
  <Logo width={34} alt=""/><b>Penko PDF</b>
  <Button id="quick" disabled={!pages.length} onClick={save}>{t('Save','Guardar')}</Button>
 </header>
}
export function FileRail(){
 const {pages,past,future,drawer,dark}=useStore()
 return <nav id="files">
  <Button className="brand"><Mascot><Logo/></Mascot></Button>
  <RailButton id="documents" icon="files" label={t('Files','Archivos')} aria-expanded={drawer} onClick={()=>drawer?closeSides():set({drawer:true})}/>
  <RailButton id="open" icon="open" label={t('Open','Abrir')} onClick={()=>choose()}/>
  <RailButton id="add" icon="new" label={t('Add PDFs','Añadir PDF')} onClick={()=>choose(true)}/>
  <RailButton id="save" icon="desktopSave" label={t('Save','Guardar')} disabled={!pages.length} onClick={save}/>
  <RailButton id="library" icon="library" label={t('Library','Biblioteca')} onClick={library}/>
  <hr/>
  <RailButton id="undo" icon="undo" label={t('Undo','Deshacer')} disabled={!past.length} onClick={()=>historyStep(true)}/>
  <RailButton id="redo" icon="redo" label={t('Redo','Rehacer')} disabled={!future.length} onClick={()=>historyStep(false)}/>
  <RailButton id="theme" icon="theme" label={t('Theme','Tema')} onClick={()=>set({dark:!dark})}/>
  <RailButton id="settings" icon="settings" label={t('Settings','Ajustes')} onClick={settings}/>
 </nav>
}
export function Drawer(){
 const {drawer}=useStore(),present=usePresence(drawer)
 const items:[string,()=>void][]=[
  [t('Open PDF','Abrir PDF'),()=>choose()],[t('Add PDFs','Añadir PDF'),()=>choose(true)],
  [t('Export a copy','Exportar una copia'),save],[t('Private workspace','Espacio privado'),library],
  [t('Close document','Cerrar documento'),()=>replace(closeDocument)]
 ]
 return <section id="drawer" className={drawer?'open':''} inert={!drawer}>{present&&<>
  <Row><h2>{t('Files','Archivos')}</h2><Button aria-label={t('Close files','Cerrar archivos')} onClick={closeSides}>×</Button></Row>
  {items.map(([label,action])=><Button key={label} className="pageBtn" onClick={()=>{closeSides();action()}}>{label}</Button>)}
  <SavedFiles locale={spanish()?'es-MX':'en-US'} close={closeSides} ask={askDiscard}/>
 </>}</section>
}
export function ToolRail({open}:{open:boolean}){
 const {pages,tab}=useStore(),none=!pages.length
 return <nav id="tools">
  {tabs().map(([key,label,icon])=><RailButton key={key} id={key} icon={icon} label={label} disabled={none} aria-expanded={open&&tab===key}
   onClick={()=>{closeSides();set({tab:key});setPanel(tab!==key||!open)}}/>)}
  <RailButton id="collapse" icon="collapse" iconOnly label={t('Toggle panel','Alternar panel')} disabled={none} aria-expanded={open} onClick={()=>setPanel(!open)}/>
 </nav>
}
