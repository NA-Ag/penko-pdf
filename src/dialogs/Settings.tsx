import {notices} from 'virtual:engines'
import {spanish,t,toggleLanguage} from '../language'
import {openMenu} from '../private/workspace'
import {closeSides,show} from '../store'
import {Cancel,Option} from './Messages'
import {Button} from '../components/ui'

export function library(){
 closeSides()
 show(t('Library','Biblioteca'),<>
  <p>{t('Files are processed in this tab without uploading. Private projects include complete original PDFs, even pages removed from the layout. Keep the source passwords. Encrypted backups are for editing, not for sharing selected pages.','Los archivos se procesan en esta pestaña sin subirlos. Los proyectos privados incluyen los PDF originales completos, incluso páginas quitadas del diseño. Conserva las contraseñas originales. Los respaldos cifrados sirven para editar, no para compartir páginas seleccionadas.')}</p>
  <Option className="primary" onClick={openMenu}>{t('Private workspace','Espacio privado')}</Option>
  <Cancel/>
 </>)
}
const licences=()=>show(t('Licences','Licencias'),<><pre>{notices}</pre><Cancel/></>)
export const settings=()=>show(t('Settings','Ajustes'),<>
 <Option onClick={toggleLanguage}>{spanish()?'English':'Español'}</Option>
 <small>{t('Ctrl / ⌘ + F · Search   /   F8 · Focus   /   ← → · Turn pages   /   Home · End','Ctrl / ⌘ + F · Buscar   /   F8 · Concentración   /   ← → · Cambiar página   /   Inicio · Fin')}</small>
 <Button onClick={licences}>{t('Licences','Licencias')}</Button>
 <Cancel/>
</>)
