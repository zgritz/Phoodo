import {i} from './icons.js'
import {today,dateLabel,shift,weekday,period,entryLabel,stats,startDB,readDiary,setDay,updateEntry,setPrefs,restoreData,validDay} from './diary.js'
import {usesSystemCamera} from './camera.js'
import {$,modal,escape as esc,sheet,close,toast,plural,dateField,fail} from './ui.js'
import {createArchive,checkArchive,prompt} from './report.js'
import {editor,thumbOf} from './editor.js'

const app=$('#app')
let diary,page='journal',day=today(),lastToday=day,week=shift(day,-weekday(day))
let range={from:shift(day,-6),to:day,mode:'week'}
let archive=null,imported=null,loading=false
let quickId=null
const textDate=d=>dateLabel(d,{day:'numeric',month:'long',...(d.slice(0,4)===today().slice(0,4)?{}:{year:'numeric'})})
const labelDay=d=>d===today()?'Сегодня':d===shift(today(),-1)?'Вчера':textDate(d)
const dow=d=>['Понедельник','Вторник','Среда','Четверг','Пятница','Суббота','Воскресенье'][weekday(d)]
const kg=w=>String(w).replace('.',',')+' кг'
const summary=()=>stats(diary.list,diary.days,period(range.from,range.to))
const daysSet=()=>new Set(diary.list.map(e=>e.date))
const disabled=val=>val?'disabled':''
function getEntryHtml(e,act='edit'){
  const type=e.photoCount?'camera':e.audio?'mic':e.barcode?'code':'text'
  const title=entryLabel(e)
  const desc=[e.meal,e.place,e.share==='Другая'?'Своя доля':e.share&&e.share!=='Всё'?e.share+' порции':''].filter(Boolean)
  return `<button class="entry" data-act="${act}" data-id="${e.id}">
    ${e.thumb?`<img class="thumb" src="${e.thumb}" alt="">`:`<span class="thumb ${type}">${i(type,25)}</span>`}
    <span class="grow"><b>${esc(title)}</b><small>${esc(desc.join(' · '))}</small></span>
    <span class="when">${act==='reuse'?esc(dateLabel(e.date,{day:'numeric',month:'short'})):e.time}
      <span>${e.audio?i('mic',15):''}${e.photoCount>1?i('image',15)+' '+e.photoCount:''}</span></span>${i('next',16)}</button>`
}
const localInfo=`<p class="privacy">${i('lock',16)}Записи хранятся только на этом устройстве</p>`

function calendar(){
  const dates=period(week,shift(week,6))
  const recorded=daysSet()
  return `<div class="week" aria-label="Дни недели">
    <button class="round" data-act="prev" aria-label="Прошлая неделя">${i('prev',20)}</button>
    ${dates.map((d,k)=>`<button data-act="day" data-date="${d}" aria-label="${dow(d)}, ${textDate(d)}" aria-pressed="${d===day}" class="day ${recorded.has(d)?'has':''} ${diary.days[d]?.done?'complete':''} ${d===today()?'current':''}" ${disabled(d>today())}>
      <span>${['Пн','Вт','Ср','Чт','Пт','Сб','Вс'][k]}</span><b>${+d.slice(-2)}</b></button>`).join('')}
    <button class="round" data-act="next" ${disabled(shift(week,7)>today())} aria-label="Следующая неделя">${i('next',20)}</button></div>`
}
function quickCaption(entry){
  return `<div class="instant">
    <button class="preview" data-act="edit" data-id="${entry.id}" aria-label="Открыть снимок"><img alt="" src="${entry.thumb}"></button>
    <div class="grow">
      <div class="row"><strong role="status" id="saveState">${i('check',17)}Сохранено</strong>
        <button class="plain" data-act="append" data-id="${entry.id}">Дополнить ${i('next',14)}</button></div>
      <input id="caption" aria-label="Подпись к снимку" placeholder="Добавить заметку…" maxlength="2000" enterkeyhint="done" value="${esc(entry.note)}">
    </div>
  </div>`
}
function bindCaption(entry){
  const field=$('#caption'),state=$('#saveState')
  let revision=0
  field.onkeydown=ev=>{
    if(ev.key==='Enter'&&!ev.isComposing)field.blur()
  }
  field.oninput=async()=>{
    const n=++revision,note=field.value.trim()
    field.dataset.pending='true'
    state.textContent='Сохраняем…'
    state.classList.remove('failed')
    try{
      await updateEntry(entry.id,{note})
      entry.note=note
      if(n!==revision||!field.isConnected)return
      delete field.dataset.pending
      const title=$('.entries [data-id="'+entry.id+'"] .grow b')
      if(title)title.textContent=entryLabel(entry)
      state.innerHTML=i('check',17)+'Сохранено'
    }catch(error){
      if(n!==revision)return
      state.textContent='Текст не сохранён'
      state.classList.add('failed')
      fail(error)
    }
  }
}
function journal(){
  const entries=diary.list.filter(e=>e.date===day)
  const lastShot=quickId&&entries.find(e=>e.id===quickId)
  const meta=diary.days[day]
  const done=entries.length&&meta?.done
  app.innerHTML=`<div class="heading">
    <div class="title"><h1>${labelDay(day)}</h1>
    <button class="date-button" data-act="pick-date">${day>=shift(today(),-1)?dow(day)+', '+textDate(day):dow(day)} ${i('down',18)}</button></div>
    ${day!==today()?'<button class="today smallbtn" data-act="today">Сегодня</button>':''}
    <button class="smallbtn weight" data-act="weight">${i('weight',20)} ${meta?.weight?kg(meta.weight):'Вес'}${meta?.weight?'':i('plus',16)}</button>
    </div>
    ${calendar()}
    <div class="dashboard">
      <section class="capture" aria-label="Добавить запись">
        <button class="hero" data-act="camera">
          <span class="camera-round">${i('camera',33)}</span><strong>Сделать фото</strong>
          <span class="hint">Сохранится сразу</span>
          <span class="subject"><img src="./assets/bun.webp" alt="">
          <svg viewBox="0 0 250 196" fill="none" aria-hidden="true"><path stroke="white" stroke-width="4.5" stroke-linecap="round" d="M15 47V28q0-10 10-10h19M206 18h19q10 0 10 10v19M15 149v19q0 10 10 10h19M206 178h19q10 0 10-10v-19"/></svg></span>
        </button>
        ${lastShot?quickCaption(lastShot):''}
        <div class="quick">
          <button class="mic" data-act="mic">${i('mic',29)}Голос</button>
          <button class="text" data-act="text">${i('text',29)}Текст</button>
          <button class="code" data-act="code">${i('code',29)}Штрихкод</button>
        </div>
      </section>
      <section class="feed card">
        <div class="row"><h2>Лента дня <small class="count">${entries.length}</small></h2>
        ${diary.list.length?`<button class="plain" data-act="recent">${i('repeat',18)} Повторить</button>`:''}</div>
        ${entries.length?`<div class="entries">${entries.map(e=>getEntryHtml(e)).join('')}</div>
        <button class="finish ${done?'finished':''}" data-act="finish" aria-pressed="${!!done}"><span>${done?i('check',16):''}</span>День записан полностью</button>`:
          `<div class="empty"><img src="./assets/empty.svg" alt=""><h3>Пока пусто</h3>
          <p>Сделай фото или добавь заметку,<br>чтобы сохранить первый приём пищи.</p></div>`}
      </section>
    </div>${localInfo}`
  if(lastShot)bindCaption(lastShot)
}
function review(){
  const s=summary(),total=s.rows.length
  const step=Math.max(1,Math.ceil(total/8))
  const high=Math.max(4,...s.rows.map(r=>r.entries.length))
  app.innerHTML=`<div class="heading"><h1>Обзор</h1>
    <button class="smallbtn" data-act="dates">${i('calendar',19)} ${dateLabel(range.from,{day:'numeric',month:'short'})} – ${dateLabel(range.to,{day:'numeric',month:'short'})}</button></div>
    <div class="tabs">${[['week','7 дней'],['month','30 дней'],['custom','Свой период']].map(([key,label])=>`<button data-act="period" data-mode="${key}" aria-pressed="${range.mode===key}">${label}</button>`).join('')}</div>
    <div class="reports">
      <section class="card">
        <div class="row"><h2>Дневник</h2><span class="small muted">${plural(s.entries.length)}</span></div>
        <div class="totals"><div><b>${s.active} <em>/ ${total}</em></b>Дней с записями</div><div><b>${s.complete}</b>Полных дней</div></div>
        <div class="plot">${s.rows.map((r,k)=>`<button data-act="day" data-date="${r.date}" aria-label="${textDate(r.date)}, ${plural(r.entries.length)}" class="bar-day ${r.done?'full':''}">
          <span style="height:${Math.max(3,100*r.entries.length/high)}%">${total<=10&&r.entries.length?'<b>'+r.entries.length+'</b>':''}</span>
          ${k%step===0?'<small>'+r.date.slice(-2)+'</small>':''}</button>`).join('')}</div>
        <p class="legend"><span></span>Записи <span></span>Полный день</p>
        <div class="metric"><span>Кафе и рестораны</span><b>${plural(s.entries.filter(e=>e.place?.startsWith('В кафе')).length)}</b></div>
        <div class="metric"><span>Перекусы</span><b>${plural(s.entries.filter(e=>e.meal==='Перекус').length)}</b></div>
        <div class="metric"><span>Выходные</span><b>${plural(s.entries.filter(e=>weekday(e.date)>4).length)}</b></div>
        <div class="metric"><span>Средний вес</span><b>${s.mean?kg(+s.mean.toFixed(2)):'Нет замеров'}</b></div>
        ${s.weights.length?`<details><summary>Замеры веса</summary>${s.weights.map(r=>`<button class="metric" data-act="day" data-date="${r.date}"><span>${textDate(r.date)}</span><b>${kg(r.weight)}</b></button>`).join('')}</details>`:''}
      </section>
      <section class="card export">
        <div class="exportIcon">${i('share',28)}</div>
        <h2>Разбор с ChatGPT</h2>
        <p>Собери ZIP за выбранные дни. Прикрепи его в чате и попроси оценить КБЖУ, сравнить будни с выходными и уточнить размеры порций.</p>
        <p class="small">Внутри — дневник, фото, голос, вес, профиль и инструкция START.txt. Ты сам выбираешь, кому отправить архив.</p>
        ${!s.entries.length&&!s.weights.length?'<p class="notice">В этом периоде ещё нет записей и замеров.</p>':!s.complete?'<p class="notice">Для точного среднего отметь полностью записанные дни в ленте.</p>':''}
        <button class="primary" data-act="archive" ${disabled(!s.entries.length&&!s.weights.length)}>${i('download')} Собрать ZIP</button>
        <button class="secondary" data-act="copy">${i('copy',19)} Скопировать запрос</button>
        <button class="plain center" data-act="settings">Цель и привычные порции ${i('next',16)}</button>
      </section>
    </div>${localInfo}`
}
function draw(){
  for(const key of ['review','journal'])$('#'+key).setAttribute('aria-current',page===key?'page':'false')
  if(page==='journal')journal()
  else review()
}
function navigate(nextPage,d=day){
  if(nextPage!==page||d!==day)quickId=null
  page=nextPage
  day=d
  week=shift(day,-weekday(day))
  draw()
  window.scrollTo(0,0)
}
async function refresh(d=day){
  diary=await readDiary()
  if(d!==day)navigate('journal',d)
  else draw()
}
function pickDate(){
  sheet('Выбрать день',`<form id="pick">${dateField('date',day,'Дата',today())}<button class="primary">Открыть день</button></form>`)
}
function weight(){
  sheet('Вес',`<p class="muted">${textDate(day)} · измерение в килограммах</p><form id="weigh">
    <label>Вес, кг<input id="kg" inputmode="decimal" type="text" maxlength="6" value="${diary.days[day]?.weight||''}" placeholder="0,0"></label>
    <button class="primary">Сохранить</button></form>${diary.days[day]?.weight?'<button class="plain center danger" data-act="clearWeight">Удалить замер</button>':''}`)
  $('#kg').focus();$('#kg').select()
}
function dates(){
  sheet('Период обзора',`<form id="range"><div class="pair">${dateField('from',range.from,'С',today())}${dateField('to',range.to,'По',today())}</div>
    <p class="small muted">До 31 дня включительно. Для длинного дневника сохрани каждый месяц отдельно.</p>
    <button class="primary">Показать</button></form>`)
}
function recent(){
  const seen=new Set()
  const recent=[...diary.list].reverse().filter(e=>{
    const key=e.note||e.barcode||e.id
    if(seen.has(key))return false
    seen.add(key)
    return true
  }).slice(0,30)
  sheet('Повторить запись',`<p class="muted">Выбери похожее блюдо. Порцию, время и фото можно изменить перед сохранением.</p>${recent.map(e=>getEntryHtml(e,'reuse')).join('')}`)
}

function settings(){
  const p=diary.prefs
  sheet('Настройки',`<p class="small muted">Phoodo 1.1 · ${usesSystemCamera(navigator)?'Системная камера':'Камера Phoodo'} · Автосохранение фото</p>
    <form id="preferences">
    <label>Подпись в отчёте<input id="name" value="${esc(p.name)}" placeholder="Имя или псевдоним" maxlength="60"></label>
    <label>Цель и привычные порции<textarea id="context" rows="4" maxlength="1800" placeholder="Например, цель — поддержание веса. В обычном контейнере 60 г сухой крупы. Мясо взвешиваю готовым.">${esc(p.context)}</textarea></label>
    <p class="small muted">Подпись появится в названии ZIP. Подсказки попадут в архив. Можно оставить поля пустыми.</p>
    <button class="primary">Сохранить</button>
    </form>
    <hr><h3>На этом устройстве</h3>
    <p class="bodycopy">Снимок с главного экрана и подпись под ним сохраняются автоматически. Дождись отметки «Сохранено». Phoodo хранит снимки в дневнике и не добавляет их в галерею.</p>
    <p class="bodycopy">У каждого телефона свой дневник. При очистке данных или удалении приложения записи могут исчезнуть.</p>
    ${navigator.standalone||matchMedia('(display-mode: standalone)').matches?'':'<p class="bodycopy">На iPhone открой ссылку в Safari, нажми «Поделиться» и «На экран Домой». Начинай дневник в установленном приложении.</p>'}
    <button class="secondary" data-act="backup">${i('download',18)} Сохранить весь дневник</button>
    <button class="secondary" data-act="restore">${i('restore',18)} Загрузить архив Phoodo</button>
    <input id="import" hidden type="file" accept=".zip,application/zip">
    <p class="small muted">Сохраняй ZIP в «Файлы» хотя бы раз в неделю. Восстановление добавит недостающие записи и замеры. Настройки и уже существующие записи не заменятся.</p>`)
  $('#import').onchange=async ev=>{
    const file=ev.target.files?.[0]
    if(!file)return
    busy('Проверяем архив')
    try{
      imported=await checkArchive(file,diary,thumbOf)
      sheet('Восстановление',`<p class="bodycopy">${plural(imported.records.length)} и ${imported.days.length} дн. с отметками можно добавить в этот дневник. Сохранятся только новые данные.</p>
        <button class="primary" data-act="merge">Добавить</button><button class="secondary" data-act="dismiss">Отмена</button>`)
    }catch(e){close();toast('Не удалось открыть архив. Используй исходный ZIP из Phoodo.')}
    finally{loading=false}
  }
}
function busy(title){
  loading=true
  sheet(title,'<div id="progress" role="status">Подожди немного…</div><progress></progress>')
  modal.querySelector('[data-act="dismiss"]').hidden=true
}
async function exportZip(all=false){
  const allDays=[...new Set([...diary.list.map(e=>e.date),...Object.keys(diary.days)])].sort()
  const s=all?stats(diary.list,diary.days,allDays):summary()
  if(!s.rows.length||!s.entries.length&&!s.weights.length)return toast('Сначала добавь запись или вес')
  busy('Создаём архив')
  try{
    const zip=await createArchive(s,diary.prefs,n=>$('#progress').textContent=`${n} из ${s.entries.length}`)
    const tag=(diary.prefs.name||'').replace(/[^а-яёa-z0-9-]/gi,'').slice(0,24)
    const name='phoodo-'+(tag?tag+'-':'')+(all?'backup-':'')+s.rows[0].date+'_'+s.rows.at(-1).date+'.zip'
    archive=new File([zip],name,{type:zip.type})
    const share=navigator.canShare?.({files:[archive]})
    sheet('Архив готов',`<p class="bodycopy">${plural(s.entries.length)} · ${Math.max(.01,archive.size/1048576).toFixed(2)} МБ</p>
      <p class="bodycopy">${all?'Сохрани копию в надёжном месте. В архиве есть личные данные.':'Сохрани ZIP в «Файлы», прикрепи к чату и напиши «Разбери дневник по START.txt». Если голос недоступен в чате, дополни описание текстом.'}</p>
      ${share?`<button class="primary" data-act="share">${i('share')} Поделиться</button>`:''}
      <button class="${share?'secondary':'primary'}" data-act="download">${i('download')} Скачать ZIP</button>
      ${all?'':`<button class="plain center" data-act="copy">${i('copy',18)} Скопировать запрос</button>`}`)
  } catch(e){close();throw e} finally{loading=false}
}
function download(){
  const a=document.createElement('a')
  a.download=archive.name
  const url=URL.createObjectURL(archive)
  a.href=url;document.body.append(a);a.click();a.remove()
  setTimeout(()=>URL.revokeObjectURL(url),60000)
}
async function copy(){
  try{await navigator.clipboard.writeText(prompt);toast('Запрос скопирован')}
  catch{sheet('Запрос для чата','<textarea id="prompt" readonly rows="12">'+esc(prompt)+'</textarea>');$('#prompt').select()}
}
const record=editor({
  getDiary:()=>diary,
  onSave:async(d,id)=>{
    quickId=id
    await refresh(d)
    if(!id)toast('Запись сохранена')
  },
  onDelete:async()=>{quickId=null;await refresh();toast('Запись удалена')}
})
function dismiss(){
  if(loading)return
  if(record.active)return record.dismiss()
  archive=null;imported=null;close()
}
async function act(btn){
  const {act,date,id,mode}=btn.dataset
  if(loading)return
  if(act==='dismiss')return dismiss()
  if(record.active)return record.act(btn)
  switch(act){
    case 'journal':return navigate('journal')
    case 'today':return navigate('journal',today())
    case 'day':return navigate('journal',date)
    case 'prev':case 'next':{
      const target=shift(day,act==='prev'?-7:7)
      return navigate('journal',target>today()?today():target)
    }
    case 'pick-date':return pickDate()
    case 'review':return navigate('review')
    case 'settings':return settings()
    case 'weight':return weight()
    case 'clearWeight':await setDay({...diary.days[day],weight:null});close();return refresh()
    case 'finish':await setDay({...diary.days[day],date:day,done:!diary.days[day]?.done});return refresh()
    case 'recent':return recent()
    case 'edit':case 'append':case 'reuse':{
      const entry=diary.list.find(e=>e.id===id)
      if(!entry)return
      if(id===quickId&&$('#caption')?.dataset.pending)return record.start(act,day,{...entry,note:$('#caption').value.trim()})
      return record.start(act,day,entry)
    }
    case 'mic':case 'code':case 'text':case 'camera':return record.start(act,day)
    case 'dates':return dates()
    case 'period':
      if(mode==='custom')return dates()
      range={from:shift(today(),mode==='week'?-6:-29),to:today(),mode}
      return draw()
    case 'archive':return exportZip()
    case 'backup':return exportZip(true)
    case 'download':return download()
    case 'share':
      try{await navigator.share({files:[archive]})}
      catch(e){if(e.name!=='AbortError')toast('Попробуй «Скачать ZIP» и открой файл вручную.')}
      return
    case 'copy':return copy()
    case 'restore':return $('#import').click()
    case 'merge':
      await restoreData(imported.records,imported.days)
      dismiss();await refresh();return toast('Дневник восстановлен')
  }
}
async function submit(form){
  switch(form.id){
    case 'pick':{
      const value=$('#date').value
      close();return navigate('journal',value)
    }
    case 'range':{
      const from=$('#from').value,to=$('#to').value
      if(!validDay(from)||!validDay(to)||from>to||period(from,to).length>31)return toast('Выбери от 1 до 31 дня по порядку')
      range={from,to,mode:'custom'}
      break
    }
    case 'weigh':{
      const value=Number($('#kg').value.replace(',','.'))
      if(!value||value<=0||value>650)return toast('Проверь вес в килограммах')
      await setDay({...diary.days[day],date:day,weight:+value.toFixed(2)})
      break
    }
    case 'preferences':
      await setPrefs({name:$('#name').value.trim(),context:$('#context').value.trim()})
      break
    default:return
  }
  close();await refresh()
}

for(const el of document.querySelectorAll('[data-icon]'))el.innerHTML=i(el.dataset.icon)
modal.oncancel=ev=>{ev.preventDefault();Promise.resolve(dismiss()).catch(fail)}
modal.addEventListener('click',ev=>{
  if(ev.target!==modal)return
  const r=modal.getBoundingClientRect()
  if(ev.clientX<r.left||ev.clientX>r.right||ev.clientY<r.top||ev.clientY>r.bottom)Promise.resolve(dismiss()).catch(fail)
})
modal.onsubmit=ev=>{ev.preventDefault();submit(ev.target).catch(fail)}
function rollover(){
  if(modal.open||!diary)return
  const d=today()
  if(d!==lastToday){
    if(day===lastToday){day=d;week=shift(d,-weekday(d))}
    if(range.mode!=='custom')range={...range,from:shift(d,range.mode==='week'?-6:-29),to:d}
    lastToday=d
    draw()
  }
}
document.addEventListener('visibilitychange',()=>{
  if(document.hidden)record.pause()
  else if(!modal.open&&!record.active&&diary){rollover();refresh().catch(fail)}
})
window.addEventListener('pagehide',()=>record.pause())
setInterval(rollover,30000)
try{
  await startDB()
  await refresh()
  document.addEventListener('click',ev=>{
    const btn=ev.target.closest('[data-act]')
    if(btn&&!btn.disabled)act(btn).catch(fail)
  })
}catch(e){
  app.innerHTML='<div class="card"><h2>Хранилище недоступно</h2><p>Открой приложение в обычной вкладке Safari и разреши хранение данных сайта. Записи пока не сохраняются.</p></div>'
  console.error(e)
}
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>{})
