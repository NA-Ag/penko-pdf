import {t} from '../language'
import {show} from '../store'
import {Close} from './Messages'

const list=():[string,string][]=>[
 ['Ctrl+O · Ctrl+S',t('Open, export','Abrir, exportar')],['Ctrl+P',t('Print','Imprimir')],['Ctrl+F',t('Search','Buscar')],['Ctrl+Z · Ctrl+Y',t('Undo, redo','Deshacer, rehacer')],
 ['Ctrl++ · Ctrl+−',t('Zoom in, zoom out. Ctrl+wheel also works','Acercar, alejar. También con Ctrl+rueda')],['Ctrl+0 · Ctrl+2 · Ctrl+1',t('Fit the page, fit the width, actual size','Ajustar la página, ajustar el ancho, tamaño real')],
 ['← · →',t('Previous and next page','Página anterior y siguiente')],[t('Home · End','Inicio · Fin'),t('First and last page','Primera y última página')],[t('Space · Page Down','Espacio · Av Pág'),t('Move down. Shift+Space moves up','Bajar. Mayús+Espacio sube')],
 [t('Delete','Supr'),t('Remove the chosen mark','Quitar la marca elegida')],['F8',t('Focus view','Vista de enfoque')],['Esc',t('Put down the tool, or leave the focus view','Soltar la herramienta o salir del enfoque')]
]
export const shortcuts=()=>show(t('Keyboard shortcuts','Atajos de teclado'),<>
 <dl className="shortcutList">{list().map(([keys,what])=><div key={keys}><dt><kbd>{keys}</kbd></dt><dd>{what}</dd></div>)}</dl><Close/>
</>)
