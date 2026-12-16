// Standard UTF-8 ZIP, method 0 (STORE). Photos and voice recordings are already
// compressed. Keep the large files as Blob slices so the phone can stream them.
const table=Uint32Array.from({length:256},(_,n)=>{
  for(let j=0;j<8;j++)n=n&1?(n>>>1)^0xedb88320:n>>>1
  return n>>>0
})
async function crc(file){
  let value=0xffffffff
  for(const b of new Uint8Array(await file.arrayBuffer()))value=table[(value^b)&255]^(value>>>8)
  return (value^0xffffffff)>>>0
}
function block(...fields){
  let at=0
  const bytes=new Uint8Array(fields.reduce((n,v)=>n+(Array.isArray(v)?4:2),0))
  const view=new DataView(bytes.buffer)
  for(const v of fields){
    if(Array.isArray(v)){view.setUint32(at,v[0],true);at+=4}
    else {view.setUint16(at,v,true);at+=2}
  }
  return bytes
}
export async function pack(items){
  const parts=[],central=[],encoder=new TextEncoder()
  const d=new Date(),time=d.getHours()*2048+d.getMinutes()*32+(d.getSeconds()>>1)
  const date=(d.getFullYear()-1980)*512+(d.getMonth()+1)*32+d.getDate()
  let offset=0
  for(const [name,value] of items){
    const content=typeof value==='string'?new Blob([value]):value
    const path=encoder.encode(name)
    const header=[20,2048,0,time,date,[await crc(content)],[content.size],[content.size],path.length,0]
    const local=block([0x04034b50],...header)
    central.push(block([0x02014b50],20,...header,0,0,0,[0],[offset]),path)
    parts.push(local,path,content)
    offset+=local.length+path.length+content.size
    if(offset>0xf0000000||central.length>=131070)throw new Error('Слишком большой архив. Выбери меньший период.')
  }
  const n=central.length/2
  const end=block([0x06054b50],0,0,n,n,[central.reduce((s,b)=>s+b.length,0)],[offset],0)
  return new Blob([...parts,...central,end],{type:'application/zip'})
}
export async function unpack(blob){
  const files=new Map(),decoder=new TextDecoder()
  let offset=0
  const invalid=()=>{throw new Error('Нужен исходный ZIP из Phoodo без перепаковки.')}
  while(offset+4<=blob.size){
    const h=new DataView(await blob.slice(offset,offset+30).arrayBuffer())
    if(h.getUint32(0,true)===0x02014b50)break
    if(h.byteLength!==30||h.getUint32(0,true)!==0x04034b50||h.getUint16(8,true)!==0||h.getUint16(6,true)&9)invalid()
    const size=h.getUint32(18,true),length=h.getUint16(26,true)
    const start=offset+30+length+h.getUint16(28,true)
    if(start+size>blob.size||size>32000000||length>200||files.size>=15000)invalid()
    const name=decoder.decode(await blob.slice(offset+30,offset+30+length).arrayBuffer())
    const file=blob.slice(start,start+size)
    if(files.has(name)||await crc(file)!==h.getUint32(14,true))invalid()
    files.set(name,file)
    offset=start+size
  }
  if(!files.has('diary.json'))invalid()
  return files
}
