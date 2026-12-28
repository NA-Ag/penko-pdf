import {expect,test} from 'vitest'
import {chapterPages,checkPages,csvRows,orderedMarks,pageEntry,rotatePage,selectedPages,tableRows,type Mark,type PageEntry} from '../src/model'

const sources=[{doc:{numPages:1}}]
const page=(marks:object[]=[],num=1):PageEntry=>({...pageEntry(0,num),marks:marks as Mark[]})

test('extract and reorder ranges',()=>{
 expect(selectedPages('3,1-2,2',3)).toEqual([2,0,1])
 for(const raw of ['0','2-1','1,','-1','4','1.5'])expect(()=>selectedPages(raw,3)).toThrow()
})
test('rotation carries page marks through four turns',()=>{
 const start=page([{angle:0,points:[[.25,.5],[.75,1]]}]),before=JSON.stringify(start)
 let p=rotatePage(start)
 expect(p.marks[0].points[1][0]).toBe(0)
 for(let i=0;i<3;i++)p=rotatePage(p)
 expect(JSON.stringify(p)).toBe(before)
 // Undo keeps earlier pages, so an edit must leave them alone.
 expect(JSON.stringify(start)).toBe(before)
})
test('reject invalid page references and marks',()=>{
 expect(checkPages([page()],sources)).toHaveLength(1)
 expect(()=>checkPages([page([],2)],sources)).toThrow()
 expect(()=>checkPages([page([{kind:'url'}])],sources)).toThrow()
})
test('chapter boundaries respect nesting, exclusions and other sources',()=>{
 const pages=[1,4,3,3,2,5].map(n=>pageEntry(0,n))
 pages.push(pageEntry(1,2))
 const outline=[{num:1,depth:0},{num:2,depth:1},{num:4,depth:0}]
 expect(chapterPages(pages,0,outline,0)).toEqual([1,3,4,5])
 expect(chapterPages(pages,0,outline,1)).toEqual([3,4,5])
})
test('redaction masks are applied last regardless of subsequent marks',()=>{
 const p={marks:[{kind:'redact'},{kind:'text'},{kind:'redact'},{kind:'ink'}]}
 expect(orderedMarks(p).map(m=>m.kind)).toEqual(['text','ink','redact','redact'])
 expect(p.marks[0].kind).toBe('redact')
})
test('private project import rejects malformed image and signature records',()=>{
 const m={color:'#ffffff',angle:0,size:2,points:[[.3,.2]]}
 // The same records with valid contents are accepted, so the contents are what is refused.
 expect(checkPages([page([{...m,kind:'image',ratio:1,data:'data:image/png;base64,AAAA'},{...m,kind:'signature',strokes:[[[.3,1]]]}])],sources)).toHaveLength(1)
 expect(()=>checkPages([page([{...m,kind:'image',ratio:1,data:'data:text/plain,test'}])],sources)).toThrow()
 expect(()=>checkPages([page([{...m,kind:'signature',strokes:[[[.3,1.1]]]}])],sources)).toThrow()
})
test('column grouping preserves gaps and CSV escapes formulas and quotes',()=>{
 const rows=tableRows([{x:12,y:1,dx:10,dy:0,text:'A'},{x:80,y:1,dx:9,dy:0,text:'B'},{x:81,y:25,dx:5,dy:0,text:'C'}],5)
 expect(JSON.stringify(rows)).toBe('[["A","B"],["","C"]]')
 expect(csvRows([['=2+2','a"b','-42']],';')).toBe("\ufeff\"'=2+2\";\"a\"\"b\";\"-42\"")
})
