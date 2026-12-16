import {i} from './icons.js'
export const $=selector=>document.querySelector(selector)
export const escape=s=>String(s??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]))
export const plural=(n,words=['запись','записи','записей'])=>n+' '+words[n%100>=11&&n%100<=14?2:n%10===1?0:n%10>=2&&n%10<=4?1:2]
export const modal=$('#modal')
let timer
export function toast(message){
  const el=$('#toast')
  const target=modal.open?modal:document.body
  target.append(el)
  el.textContent=message
  el.classList.add('visible')
  clearTimeout(timer)
  timer=setTimeout(()=>el.classList.remove('visible'),3400)
}
export function leave(){
  if(modal.contains($('#toast')))document.body.append($('#toast'))
}
export function close(){
  leave()
  modal.close()
  modal.innerHTML=''
  document.body.classList.remove('scroll-lock')
}
export function sheet(title,html,css=''){
  leave()
  modal.className=css
  modal.innerHTML=`<div class="sheet"><div class="sheet-head"><h2 id="modal-title">${title}</h2>
    <button class="round" data-act="dismiss" aria-label="Закрыть" autofocus>${i('x')}</button></div>${html}</div>`
  if(!modal.open)modal.showModal()
  document.body.classList.add('scroll-lock')
  modal.scrollTop=0
  modal.querySelector('[autofocus]')?.focus({preventScroll:true})
}
export function dateField(key,value,caption,max=''){
  return `<label>${caption}<input type="date" required id="${key}" value="${value}" ${max?'max="'+max+'"':''}></label>`
}
export function fail(e){
  console.error(e)
  toast(e.name==='QuotaExceededError'?'Место на устройстве закончилось. Сохрани архив и освободи место.':e.message||'Не получилось сохранить. Попробуй ещё раз.')
}
