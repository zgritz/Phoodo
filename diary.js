export const pad = n => String(n).padStart(2,'0')
export const dateKey = d => [d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-')
export const today = () => dateKey(new Date())
export const dayDate = key => new Date(key+'T12:00:00')
export const timeNow = () => { const d=new Date(); return pad(d.getHours())+':'+pad(d.getMinutes()) }
export const shift = (key,n) => {
  const d=dayDate(key)
  d.setDate(d.getDate()+n)
  return dateKey(d)
}
export const weekday = key => (dayDate(key).getDay()+6)%7
export const dateLabel = (day,format={day:'numeric',month:'long'}) => dayDate(day).toLocaleDateString('ru-RU',format)
export const validDay = d => typeof d==='string' && /^\d{4}-\d\d-\d\d$/.test(d) && dateKey(dayDate(d))===d
export const validTime = t => typeof t==='string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t)
export const newId = () => crypto.randomUUID ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('')
export function period(from,to){
  if(!validDay(from)||!validDay(to)||from>to) return []
  const days=[]
  for(let d=from;d<=to&&days.length<367;d=shift(d,1)) days.push(d)
  return days
}
export const mealTypes=['Завтрак','Обед','Ужин','Перекус','Напиток','Другое']
export const placeTypes=['Дома','На работе','В кафе или ресторане','В гостях','В пути']
export const shareTypes=['Всё','¾','½','⅓','¼','Другая']
export const modes={camera:'Фото',mic:'Голос',text:'Текст',code:'Штрихкод'}
export function defaultMeal(time){
  const h=+time.slice(0,2)
  return h<5?'Перекус':h<11?'Завтрак':h<12?'Перекус':h<16?'Обед':h<18?'Перекус':h<22?'Ужин':'Перекус'
}
export function stats(list,days,keys){
  const byDate=new Map(keys.map(k=>[k,[]]))
  list.forEach(e=>byDate.get(e.date)?.push(e))
  const rows=keys.map(date=>({ date,...days[date],entries:byDate.get(date) }))
  const entries=rows.flatMap(r=>r.entries)
  const weights=rows.filter(r=>r.weight)
  return {rows,entries,weights,active:rows.filter(r=>r.entries.length).length,
    complete:rows.filter(r=>r.done&&r.entries.length).length,
    mean:weights.length?weights.reduce((s,d)=>s+d.weight,0)/weights.length:null}
}

// Attachments are actual Blobs. Read only metadata until an entry is opened.
let db
const result = req => new Promise((ok,bad)=>{req.onsuccess=()=>ok(req.result);req.onerror=()=>bad(req.error)})
export async function startDB(){
  const req=indexedDB.open('phoodo-local-v1',1)
  req.onupgradeneeded=()=>{
    for(const s of ['entries','media','days','prefs']) req.result.createObjectStore(s)
  }
  db=await result(req)
  db.onversionchange=()=>db.close()
}
export function get(store,key){
  return result(db.transaction(store).objectStore(store).get(key))
}
const all=store=>result(db.transaction(store).objectStore(store).getAll())
export async function readDiary(){
  const [list,days,prefs]=await Promise.all([all('entries'),all('days'),get('prefs','me')])
  list.sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time)||a.created-b.created)
  return {list,days:Object.fromEntries(days.map(d=>[d.date,d])),prefs:prefs||{}}
}
function write(stores,callback) {
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(stores,'readwrite')
    tx.oncomplete=()=>resolve()
    tx.onabort=()=>reject(tx.error||new Error('Запись прервана'))
    try{callback(s=>tx.objectStore(s))}catch(error){tx.abort();reject(error)}
  })
}
export const setPrefs=p=>write(['prefs'],s=>s('prefs').put(p,'me'))
export const setDay=d=>write(['days'],s=>s('days').put(d,d.date))
// Start the transaction during input, without waiting for blur or a timer.
// Reading inside the same transaction preserves concurrent edits and deletions.
export const updateEntry=(id,changes,attachments=null)=>write(attachments?['entries','media']:['entries'],s=>{
  const store=s('entries')
  const req=store.get(id)
  if(attachments)s('media').put(attachments,id)
  req.onsuccess=()=>{
    if(req.result)store.put({...req.result,...changes},id)
    else store.transaction.abort()
  }
})
export const saveEntry=(entry,media,oldDay=null)=>write(['entries','media','days'],s=>{
  if(oldDay)s('days').put({...oldDay,done:false},oldDay.date)
  s('entries').put(entry,entry.id)
  s('media').put(media,entry.id)
})
export const deleteEntry=(id,lastDay)=>write(['entries','media','days'],s=>{
  s('entries').delete(id)
  s('media').delete(id)
  if(lastDay)s('days').put({...lastDay,done:false},lastDay.date)
})
export const restoreData=(records,days)=>write(['entries','media','days'],s=>{
  for(const [entry,media] of records){
    s('entries').add(entry,entry.id)
    s('media').add(media,entry.id)
  }
  for(const d of days)s('days').add(d,d.date)
})
export function entryLabel(e){
  return e.note.trim()||e.barcode|| (e.photoCount?'Фото блюда':e.audio?'Голосовая заметка':modes[e.kind])
}
