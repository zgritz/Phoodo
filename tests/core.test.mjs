import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'

const base = existsSync(new URL('../dist/diary.js',import.meta.url))?'../dist/':'../'
const {validDay,period,shift,weekday,stats,newId} = await import(base+'diary.js')
const {scanLine,validCode} = await import(base+'barcode.js')
const {unpack} = await import(base+'zip.js')
const {createArchive,checkArchive} = await import(base+'report.js')

test('Local day and month boundaries',()=>{
  assert.equal(shift('2025-12-31',1),'2026-01-01')
  assert.equal(shift('2024-03-01',-1),'2024-02-29')
  assert.equal(weekday('2026-12-13'),6)
  assert.equal(validDay('2025-02-29'),false)
  assert.equal(period('2026-10-01','2026-10-31').length,31)
  assert.equal(period('2026-03-06','2026-03-12').length,7)
})
function sample(date,kind='text'){
  return {id:newId(),date,kind,time:'11:18',created:Date.now(),note:'Печенье, кофе с молоком',
    meal:'Перекус',place:'Дома',share:'½',barcode:'',thumb:'do not export',photoCount:0,audio:false}
}
test('No inferred zero meals, completeness needs actual records and explicit mark',()=>{
  const days={'2026-11-01':{done:true,weight:68},'2026-11-02':{done:true},'2026-11-03':{weight:70}}
  const s=stats([sample('2026-11-01'),sample('2026-11-03'),sample('2026-12-01')],days,period('2026-11-01','2026-11-30'))
  assert.equal(s.rows.length,30)
  assert.equal(s.entries.length,2)
  assert.equal(s.active,2)
  assert.equal(s.complete,1)
  assert.equal(s.mean,69)
})
test('Local EAN decoding in both directions, genuine codes and invalid checksum',()=>{
  // The test bit patterns are independent of the run-length decoder.
  const L=['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011']
  const inverse=s=>s.replace(/[10]/g,c=>Number(!Number(c)))
  for(const code of ['4006381333931','96385074','0036000291452']){
    assert.ok(validCode(code))
    const size=code.length===13?6:4
    const symbols=code.slice(-2*size).split('').map(n=>L[n])
    const mask=code.startsWith('4')?'LGLLGG':'LLLLLL'
    const lhs=symbols.slice(0,size).map((s,k)=>mask[k]==='G'?inverse([...s].reverse().join('')):s).join('')
    const rhs=inverse(symbols.slice(size).join(''))
    const bits='00000000000101'+lhs+'01010'+rhs+'10100000000000'
    const line=Array.from(bits).flatMap(c=>c==='1'?[40,30,49]:[218,223,200])
    assert.equal(scanLine(line),code)
    assert.equal(scanLine(line.reverse()),code)
  }
  assert.equal(scanLine(new Uint8Array(800).fill(225)),undefined)
  assert.equal(validCode('4006381333930'),false)
  assert.equal(validCode('036000291452'),true)
})
test('ZIP round-trip with photo, audio, weight, no duplicate entries',async()=>{
  const date='2026-11-07'
  const entry={...sample(date,'camera'),photoCount:1,audio:true}
  const data=stats([entry],{[date]:{weight:68.2,done:true}},[date,'2026-11-08'])
  const photo=new Blob(['sample-1'],{type:'image/jpeg'})
  const audio=new Blob(['sample-2'],{type:'audio/mp4'})
  const blob=await createArchive(data,{},null,()=>({photos:[photo],audio}))
  const files=await unpack(blob)
  const exported=JSON.parse(await files.get('diary.json').text())
  assert.equal(exported.days[0].weekend,true)
  assert.equal(exported.days[0].entries[0].thumb,undefined)
  assert.equal(exported.days[1].done,false)
  assert.ok(files.get('START.txt'))
  const restored=await checkArchive(blob,{list:[],days:{}},()=>null)
  assert.deepEqual(restored.days,[{date,weight:68.2,done:true}])
  assert.equal(restored.records.length,1)
  assert.equal(restored.records[0][0].share,'½')
  assert.equal(await restored.records[0][1].photos[0].text(),'sample-1')
  assert.equal(await restored.records[0][1].audio.text(),'sample-2')
  assert.equal(restored.records[0][1].audio.type,'audio/mp4')
  assert.deepEqual(await checkArchive(blob,{list:[entry],days:{[date]:{weight:68}}},()=>null),{records:[],days:[]})
  const bytes=new Uint8Array(await blob.arrayBuffer())
  bytes[41]^=1
  await assert.rejects(unpack(new Blob([bytes])))
})
test('Monthly archive makes collision-free entry names',async()=>{
  const dates=period('2026-05-01','2026-05-31')
  const entries=dates.flatMap(date=>Array.from({length:6},()=>sample(date,'camera')))
  const blob=await createArchive(stats(entries,{},dates),{name:'Test'},null,()=>({photos:[new Blob(['camera'])],audio:null}))
  const files=await unpack(blob)
  assert.equal(files.size,31*6+2)
  assert.equal((await checkArchive(blob,{list:[],days:{}},()=>null)).records.length,186)
})
