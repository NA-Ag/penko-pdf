import {flushSync} from 'react-dom'
import {adjustZoom,getState,set,workArea} from './store'

/** Changes the zoom while the point under the pointer, or the middle of the desk, stays in place. */
export function zoomAt(factor:number|'actual',x?:number,y?:number){
 const area=workArea.current,page=area?.querySelector('[data-page="'+getState().at+'"]')
 if(!area||!page)return
 const box=area.getBoundingClientRect(),cx=x??box.left+box.width/2,cy=y??box.top+box.height/2
 const r=page.getBoundingClientRect(),u=(cx-r.left)/r.width,v=(cy-r.top)/r.height
 flushSync(()=>factor==='actual'?set({fit:false,zoom:1}):adjustZoom(factor))
 const n=page.getBoundingClientRect()
 area.scrollLeft+=n.left+u*n.width-cx;area.scrollTop+=n.top+v*n.height-cy
}
export const scrollBy=(part:number)=>{const area=workArea.current;area?.scrollBy({top:area.clientHeight*part})}
