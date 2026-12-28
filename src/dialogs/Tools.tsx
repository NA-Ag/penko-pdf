import type {ReactNode} from 'react'
import {t} from '../language'
import {closeSides,show} from '../store'
import {comparePages} from './Compare'
import {editSourceText} from './EditText'
import {fillFields} from './Forms'
import {exportChoice} from './Export'
import {shortcuts} from './Shortcuts'
import {pageNumbers,watermark} from './Stamping'
import {printPages} from '../print'
import {addImage,newField,redact,sign,stamp} from './Marks'
import {Cancel,Option} from './Messages'
import {officeFiles} from './Office'
import {bookmarks,organize} from './Pages'
import {findRedactions,inspectSources} from './Review'
import {recognizeText} from './Scan'
import {extractTable} from './Table'

const Group=({children}:{children:ReactNode})=><strong className="toolGroup">{children}</strong>
export function advancedTools(){
 closeSides()
 show(t('PDF tools','Herramientas de PDF'),<>
  <Option className="primary" onClick={officeFiles}>Penko Office</Option>
  <Group>{t('Edit and organize','Editar y organizar')}</Group>
  <Option onClick={editSourceText}>{t('Edit existing text','Editar texto existente')}</Option>
  <Option onClick={addImage}>{t('Insert picture','Insertar imagen')}</Option>
  <Option onClick={organize}>{t('Organize pages','Organizar páginas')}</Option>
  <Option onClick={pageNumbers}>{t('Page numbers and headers','Números de página y encabezados')}</Option>
  <Option onClick={watermark}>{t('Watermark','Marca de agua')}</Option>
  <Option onClick={bookmarks}>{t('Bookmarks','Marcadores')}</Option>
  <Group>{t('Forms and signatures','Formularios y firmas')}</Group>
  <Option onClick={fillFields}>{t('Fill form','Rellenar formulario')}</Option>
  <Option onClick={newField}>{t('Create form field','Crear campo de formulario')}</Option>
  <Option onClick={sign}>{t('Draw signature','Dibujar firma')}</Option>
  <Option onClick={stamp}>{t('Stamp','Sello')}</Option>
  <Group>{t('Review and protect','Revisar y proteger')}</Group>
  <Option onClick={inspectSources}>{t('Document inspector','Inspector del documento')}</Option>
  <Option onClick={comparePages}>{t('Compare PDFs','Comparar PDF')}</Option>
  <Option onClick={findRedactions}>{t('Find and redact','Buscar y censurar')}</Option>
  <Option onClick={redact}>{t('Redact areas','Censurar áreas')}</Option>
  <Option onClick={()=>exportChoice({focus:'password'})}>{t('Protect with a password','Proteger con contraseña')}</Option>
  <Option onClick={()=>exportChoice({small:true})}>{t('Reduce file size','Reducir el tamaño')}</Option>
  <Option onClick={printPages}>{t('Print','Imprimir')}</Option>
  <Option onClick={shortcuts}>{t('Keyboard shortcuts','Atajos de teclado')}</Option>
  <Group>{t('Extract','Extraer')}</Group>
  <Option onClick={recognizeText}>{t('Read a scan','Leer un escaneo')}</Option>
  <Option onClick={extractTable}>{t('Extract table','Extraer tabla')}</Option>
  <Cancel/>
 </>)
}
