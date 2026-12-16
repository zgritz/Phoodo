import {i} from './icons.js'
import {defaultMeal,placeTypes,mealTypes,shareTypes,newId,today,validDay,validTime,timeNow,saveEntry,updateEntry,get,deleteEntry} from './diary.js'
import {readCode,validCode} from './barcode.js'
import {usesSystemCamera,pickPhoto} from './camera.js'
import {$,modal,escape as esc,sheet,close,toast,fail,dateField} from './ui.js'

function canvasOf(source,w,h,maxEdge=1500){
  if(!w||!h)throw new Error('Дождись изображения с камеры')
  const canvas=document.createElement('canvas')
  const scale=Math.min(maxEdge/Math.max(w,h),1)
  canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale)
  canvas.getContext('2d',{alpha:false,willReadFrequently:true}).drawImage(source,0,0,canvas.width,canvas.height)
  return canvas
}
function asJPEG(canvas){
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Кадр не получился. Сними ещё раз.')),'image/jpeg',.84))
}
async function renderImage(blob,edge){
  const img=new Image()
  const url=URL.createObjectURL(blob)
  try{
    img.src=url
    await img.decode()
    return canvasOf(img,img.naturalWidth,img.naturalHeight,edge)
  }finally{URL.revokeObjectURL(url)}
}
export async function thumbOf(blob){
  const canvas=await renderImage(blob,180)
  return canvas.toDataURL('image/jpeg',.75)
}
function pick(key,items,current,extra=''){
  return `<div class="chips ${extra}">${items.map(value=>`<button data-act="option" data-field="${key}" data-value="${value}" aria-pressed="${current===value}">${value}</button>`).join('')}</div>`
}
const button=(a,label,icon,cls='plain')=>`<button class="${cls}" data-act="${a}">${i(icon,20)}${label}</button>`
function stop(stream){stream?.getTracks().forEach(t=>t.stop())}
const noAccess=(type,error)=>{
  if(!window.isSecureContext)return 'Открой Phoodo по защищённой ссылке HTTPS.'
  if(error?.name==='NotFoundError')return type==='Камера'?'Камера не подключена или занята.':'Микрофон не подключён или занят.'
  return 'Разреши доступ в настройках сайта и попробуй ещё раз. Можно сохранить текстовую заметку.'
}
export function editor({getDiary,onSave,onDelete}){
  const systemCamera=usesSystemCamera(navigator)
  let draft=null,original=null,media=null,view='',mode='',changed=false,busy=false
  let quickShot=false
  let appending=false,writing=null,mediaChanged=false
  let stream=null,recorder=null,timer,scanTimer,token=0,facing='environment'
  let urls=[],previous=''
  const objectURL=file=>{
    const url=URL.createObjectURL(file)
    urls.push(url)
    return url
  }
  function resetDevices(){
    ++token
    clearInterval(timer);clearTimeout(scanTimer)
    if(recorder?.state==='recording'){recorder.onstop=null;recorder.stop()}
    recorder=null
    stop(stream);stream=null
    urls.forEach(url=>URL.revokeObjectURL(url));urls=[]
  }
  function finish(){
    resetDevices()
    appending=false;writing=null;mediaChanged=false
    draft=null;original=null;media=null;view='';busy=false;changed=false
    close()
  }
  function exitEditor(){
    const added=appending&&draft
    finish()
    if(added)return onSave(added.date,added.id)
  }
  async function dismiss(){
    if(busy)return
    if(view==='zoom'||view==='confirm'||view==='delete')return form()
    if(view==='voice'&&recorder?.state==='recording')return endRecording()
    if((view==='live'||view==='voice')&&(previous==='form'||changed||original||draft.kind==='text'))return form()
    if(writing){
      try{await writing}catch{return}
      if(!draft||writing)return
    }
    if(!changed)return exitEditor()
    resetDevices()
    view='confirm'
    sheet('Выйти без сохранения?',`<p class="bodycopy">${appending?'Снимок останется в дневнике. Последние изменения не сохранились.':'Изменения в этой записи потеряются.'}</p>
      <button data-act="resume" class="primary">Продолжить запись</button>
      <button data-act="discard" class="secondary danger">Не сохранять</button>`)
  }
  async function start(action,date,entry,file){
    if(draft)return
    // Do not create a draft until the user accepts a picture. Some versions
    // of iOS never send a cancel event when the camera is dismissed.
    if(systemCamera&&!file&&(action==='camera'||action==='code')){
      return pickPhoto(document.body,true,photo=>start(action,date,null,photo).catch(fail))
    }
    quickShot=action==='camera'
    appending=action==='append'
    const time=timeNow()
    original=action==='edit'||appending?entry:null
    mode=entry?.kind||action
    changed=action==='reuse'
    draft={note:'',barcode:'',place:'',share:'Всё',meal:defaultMeal(time),...entry,
      kind:mode,id:original?.id||newId(),created:original?.created||Date.now(),date,time:original?.time||time}
    if(action==='reuse')draft.reusedFrom=entry.id
    if(entry){
      busy=true
      try{media=await get('media',entry.id)||{photos:[],audio:null}}
      catch(e){finish();throw e}
      finally{busy=false}
    }else media={photos:[],audio:null}
    if(file){
      const hint=$('.hero .hint'),last=$('.instant')
      if(quickShot&&hint){
        hint.textContent='Сохраняем…'
        if(last)last.hidden=true
      }
      try{await capture(file)}
      finally{
        if(hint?.isConnected)hint.textContent='Сохранится сразу'
        if(last?.isConnected)last.hidden=false
      }
      return
    }
    if(action==='camera'||action==='code')return live(action)
    if(action==='mic')return voice()
    form()
    if(action==='text')$('#note').focus()
  }
  function showWriteState(){
    if(!appending||view!=='form')return
    const state=$('#appendState')
    state.textContent=writing?'Сохраняем…':changed?'Не сохранено':'Сохранено'
    state.classList.toggle('failed',changed&&!writing)
    $('#retryAppend').hidden=!!writing||!changed
  }
  // Only "Дополнить" auto-writes to the just-created record. The full
  // editor retains explicit save/discard, including for destructive edits.
  function edited(attachments=false){
    changed=true
    if(!appending)return
    mediaChanged||=attachments
    const {note,barcode,meal,place,share,kind,id}=draft
    const fields={note:note.trim(),barcode,meal,place,share,kind}
    if(mediaChanged)Object.assign(fields,{photoCount:media.photos.length,audio:!!media.audio})
    const job=updateEntry(id,fields,mediaChanged?media:null)
    writing=job
    showWriteState()
    job.then(()=>{
      if(writing!==job)return
      writing=null;changed=false;mediaChanged=false
      showWriteState()
    },error=>{
      if(writing!==job)return
      writing=null
      showWriteState()
      fail(error)
    })
  }
  function form(){
    resetDevices()
    quickShot=false
    view='form'
    const d=draft
    const showDetails=!!d.place||d.share!=='Всё'
    const isCode=d.kind==='code'||d.barcode
    sheet(appending?'Дополнить <span id="appendState" role="status"></span>':original?'Запись':'Новая запись',`<div class="editor">
      ${appending?'<button class="secondary" data-act="retryAppend" id="retryAppend" hidden>Повторить сохранение</button>':''}
      <div class="media-list">${media.photos.map((p,j)=>`<div class="photo">
        <button class="pic" data-act="zoom" data-idx="${j}" aria-label="Посмотреть фото ${j+1}"><img src="${objectURL(p)}" alt="Снимок ${j+1}"></button>
        ${!appending||j>=original.photoCount?`<button class="remove" data-act="dropPhoto" data-idx="${j}" aria-label="Убрать фото ${j+1}">${i('x',16)}</button>`:''}</div>`).join('')}</div>
      ${media.audio?`<div class="row sound"><audio controls preload="metadata" src="${objectURL(media.audio)}"></audio>${!appending||!original.audio?`<button class="round" aria-label="Убрать голос" data-act="dropAudio">${i('trash',18)}</button>`:''}</div>`:''}
      ${isCode?`<label>Штрихкод<input inputmode="numeric" id="barcode" type="text" maxlength="32" value="${esc(d.barcode)}" placeholder="Можно вписать цифры"></label>
        <p class="small muted" id="barcodeStatus"></p>`:''}
      <textarea id="note" maxlength="2000" aria-label="Заметка" rows="${media.photos.length?2:3}" placeholder="${isCode?'Название, сколько съедено…':'Что и сколько? Можно без граммов'}">${esc(d.note)}</textarea>
      <div class="tools">${media.photos.length<4?button('camera','Фото','camera'):''}${!media.audio?button('mic','Голос','mic'):''}${media.photos.length<4?button('code','Штрихкод','code'):''}${systemCamera&&media.photos.length<4?'<button data-act="importPhoto" aria-label="Добавить из файла">'+i('image',20)+'</button>':''}</div>
      ${appending?'':`<div class="pair">${dateField('editDate',d.date,'Дата',today())}
        <label>Время<input type="time" id="editTime" value="${d.time}" required></label></div>`}
      <div class="options"><label>Приём пищи</label>${pick('meal',mealTypes,d.meal)}</div>
      <details ${showDetails?'open':''}><summary>Место и моя доля</summary>
        <label>Место</label>${pick('place',placeTypes,d.place)}
        <label>Моя доля от общего блюда</label>${pick('share',shareTypes,d.share)}
        <p class="small muted">Если делили поровну на двоих, выбери ½. Другую долю можно описать в заметке.</p>
      </details>
      ${original&&!appending?button('askDelete','Удалить запись','trash','plain center danger'):''}
      ${appending?'':`<div class="sticky"><button class="primary" data-act="save">${i('check')}Сохранить</button></div>`}
    </div>`,appending?'append':'')
    showWriteState()
    if(isCode)codeInfo()
    const update=()=>{
      const save=$('[data-act="save"]')
      if(save)save.disabled=!(d.note.trim()||d.barcode||media.audio||media.photos.length)
    }
    update()
    for(const [el,key] of [['note','note'],['editDate','date'],['editTime','time'],['barcode','barcode']]){
      const field=$('#'+el)
      if(!field)continue
      field.oninput=()=>{
        if(key==='barcode')field.value=field.value.replace(/\D/g,'')
        const old=d.time
        d[key]=field.value
        if(key==='time'&&d.meal===defaultMeal(old)){
          d.meal=defaultMeal(field.value)
          modal.querySelectorAll('[data-field="meal"]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.value===d.meal))
        }
        if(key==='barcode')codeInfo()
        edited()
        update()
      }
    }
  }
  function codeInfo(){
    const code=draft.barcode
    const previous=getDiary().list.findLast(e=>e.id!==draft.id&&e.barcode===code&&e.note&&code)
    $('#barcodeStatus').textContent=previous?'В прошлый раз: '+previous.note.slice(0,130):
      !code?'Сохрани фото кода или допиши цифры. Состав лучше снять отдельно.':
      validCode(code)?'Код проверен. Сфотографируй состав и КБЖУ на упаковке.':'Проверь цифры или оставь фото штрихкода.'
  }
  async function commit(quickThumb){
    const d=draft
    const thumb=quickThumb||(media.photos.length?await thumbOf(media.photos[0]):null)
    const record={...d,note:d.note.trim(),thumb,photoCount:media.photos.length,audio:!!media.audio}
    const old=lastDay(original)
    await saveEntry(record,media,old&&original.date!==d.date?old:null)
    navigator.storage?.persist?.().catch(()=>{})
    finish()
    await onSave(d.date,quickThumb?record.id:null)
  }
  async function save(){
    if(busy)return
    const d=draft
    if(!validTime(d.time)||!validDay(d.date)||d.date>today())return toast('Проверь дату и время')
    if(!d.note.trim()&&!d.barcode&&!media.audio&&!media.photos.length)return toast('Сначала добавь фото, голос, код или текст')
    busy=true
    try{await commit()}finally{busy=false}
  }
  function lastDay(e){
    const {days,list}=getDiary()
    return e&&days[e.date]?.done&&list.filter(row=>row.date===e.date).length===1?days[e.date]:null
  }
  async function live(action){
    resetDevices()
    if(media.photos.length>=4){form();return toast('До четырёх фото в одной записи')}
    if(view!=='live')previous=view
    view='live'
    const current=token,code=action==='code'
    if(code&&!draft.barcode)draft.kind='code'
    mode=action
    sheet(code?'Штрихкод':'Фото еды',`<div class="live">
      <div class="visor"><video id="video" autoplay muted playsinline></video>
        <div id="guide" class="${code?'scanner':''}" hidden></div>
        <div id="status" role="status">Подключаем камеру…</div></div>
      <p class="camera-note">${code?'Помести весь код в рамку. Можно просто снять его для разбора.':'Снимок останется в дневнике и не попадёт в «Фото».'}</p>
      <div class="controls"><button class="lens" data-act="choose" aria-label="Добавить из файла">${i('image',25)}</button>
        <button class="shutter" data-act="snap" aria-label="Сделать снимок" disabled></button>
        <button class="lens" data-act="flip" aria-label="Сменить камеру">${i('flip',25)}</button></div>
      <button class="plain center" data-act="manual">${i('edit',17)}${code?'Ввести цифры':'Добавить текст'}</button>
      <input id="file" type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" hidden>
    </div>`,'dark')
    $('#file').onchange=async e=>{
      const blob=e.target.files?.[0]
      if(!blob||view!=='live')return
      try{await capture(blob)}catch(error){fail(error)}
    }
    try{
      const s=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:facing},width:{ideal:1920},height:{ideal:1440}},audio:false})
      if(current!==token||document.hidden){stop(s);return}
      stream=s
      const video=$('#video')
      video.muted=true
      video.srcObject=s
      await video.play()
      if(current!==token)return
      $('#status').hidden=true
      $('#guide').hidden=false
      $('.shutter').disabled=false
      if(code){
        const scan=async()=>{
          if(current!==token||busy)return
          try{
            const frame=canvasOf(video,video.videoWidth,video.videoHeight)
            const hit=await readCode(frame)
            if(current!==token)return
            if(hit&&!busy){await capture(frame,hit);return}
          }catch{/* Manual capture stays available. */}
          if(current===token)scanTimer=setTimeout(scan,420)
        }
        scanTimer=setTimeout(scan,350)
      }
    }catch(e){
      if(current!==token)return
      stop(stream);stream=null
      $('#status').innerHTML=`<div>${i('camera',40)}<h3>Камера недоступна</h3><p>${noAccess('Камера',e)}</p>
        <button class="lens retry" data-act="retry">Повторить</button></div>`
    }
  }
  async function capture(source,found='',action=mode){
    if(busy||!draft||media.photos.length>=4)return
    busy=true
    const current=token
    try{
      const canvas=source instanceof Blob?await renderImage(source,1500):source
      const code=action==='code'
      const photo=await asJPEG(canvas)
      const n=found||(code?await readCode(canvas):'')
      if(current!==token)return
      media.photos.push(photo)
      if(code&&!draft.barcode)draft.kind='code'
      if(n)draft.barcode=n
      edited(true)
      if(quickShot){
        const thumb=canvasOf(canvas,canvas.width,canvas.height,180).toDataURL('image/jpeg',.75)
        await commit(thumb)
        return
      }
      form()
      if(code)toast(n?'Штрихкод считан':'Снимок добавлен. Цифры можно вписать вручную.')
    }catch(error){
      // On a failed write retain the photo in the editor so saving can be retried.
      if(draft&&current===token){
        if(media.photos.length&&quickShot)form()
        else if(!view)finish()
      }
      if(error.name==='EncodingError')throw new Error('Не удалось прочитать фото. Попробуй снять ещё раз.')
      throw error
    }finally{busy=false}
  }

  async function voice(){
    resetDevices()
    previous=view
    view='voice'
    const current=token
    sheet('Голосовая заметка',`<section class="record">
      <div class="pulse">${i('mic',40)}</div>
      <strong id="duration">0:00</strong><p id="voiceText">Подключаем микрофон…</p>
      <button data-act="end" class="primary" disabled>Завершить запись</button>
      <button data-act="manual" class="plain center">Написать текст</button>
    </section>`)
    try{
      if(!window.MediaRecorder)throw new Error()
      const s=await navigator.mediaDevices.getUserMedia({audio:true})
      if(current!==token||document.hidden){stop(s);return}
      stream=s
      const chunks=[]
      const r=new MediaRecorder(s)
      recorder=r
      r.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
      r.onstop=()=>{
        if(current!==token)return
        if(chunks.length){
          media.audio=new Blob(chunks,{type:chunks[0].type||r.mimeType||'audio/mp4'})
          edited(true)
        }
        form()
        if(!chunks.length)toast('Запись пуста. Попробуй ещё раз.')
      }
      r.onerror=()=>{if(current===token){form();toast('Запись прервана. Попробуй ещё раз.')}}
      r.start()
      const at=Date.now()
      $('#voiceText').textContent='Идёт запись · до двух минут'
      $('[data-act="manual"]').hidden=true
      $('[data-act="end"]').disabled=false
      $('.pulse').classList.add('on')
      timer=setInterval(()=>{
        if(current!==token)return
        const elapsed=Math.floor((Date.now()-at)/1000)
        $('#duration').textContent=Math.floor(elapsed/60)+':'+String(elapsed%60).padStart(2,'0')
        if(elapsed>=120)endRecording()
      },250)
    }catch(e){
      if(current!==token)return
      stop(stream)
      $('#voiceText').textContent=noAccess('Микрофон',e)+' Также доступна диктовка с клавиатуры.'
      $('[data-act="end"]').hidden=true
    }
  }
  function endRecording(){
    if(recorder?.state==='recording'){
      clearInterval(timer)
      recorder.stop()
      stop(stream)
    }
  }
  function pause(){
    // Leave the capture button ready for the next launch. A system camera
    // or file picker also hides the app temporarily, so keep that edit open.
    if(appending&&view==='form'&&!busy&&!changed&&!modal.querySelector('[data-photo-picker]')){
      finish()
      return
    }
    if(view==='live'&&!busy){
      resetDevices()
      $('#guide').hidden=true
      $('#status').hidden=false
      $('#status').innerHTML='<button class="lens retry" data-act="retry">Включить камеру</button>'
      $('.shutter').disabled=true
    }
    if(view==='voice'){
      if(recorder)endRecording()
      else form()
    }
  }
  async function act(b){
    if(busy)return
    const {act,idx,field,value}=b.dataset
    switch(act){
      case 'option':{
        const match=field==='place'&&draft[field]===value
        draft[field]=match?'':value
        edited()
        for(const other of b.parentElement.children)other.setAttribute('aria-pressed',other.dataset.value===draft[field])
        return
      }
      case 'camera':case 'code':case 'importPhoto':{
        if(!systemCamera&&act!=='importPhoto')return live(act)
        const current=token
        return pickPhoto(modal,act!=='importPhoto',photo=>{
          if(current===token)capture(photo,'',act).catch(fail)
        })
      }
      case 'flip':facing=facing==='environment'?'user':'environment';return live(mode)
      case 'retry':return live(mode)
      case 'choose':return $('#file').click()
      case 'snap':{
        const v=$('#video')
        return capture(canvasOf(v,v.videoWidth,v.videoHeight))
      }
      case 'manual':{
        if(recorder?.state==='recording')return endRecording()
        form()
        $(mode==='code'&&$('#barcode')?'#barcode':'#note').focus()
        return
      }
      case 'mic':return voice()
      case 'end':return endRecording()
      case 'dropPhoto':media.photos.splice(+idx,1);edited(true);return form()
      case 'dropAudio':media.audio=null;edited(true);return form()
      case 'zoom':
        resetDevices();view='zoom'
        return sheet('Фото',`<img class="zoom" alt="Снимок еды" src="${objectURL(media.photos[+idx])}">`,'dark')
      case 'askDelete':
        resetDevices();view='delete'
        return sheet('Удалить запись?',`<p class="bodycopy">Фото, голос и текст будут удалены из дневника.</p>
          <button class="primary dangerFill" data-act="delete">Удалить</button>
          <button class="secondary" data-act="resume">Отмена</button>`)
      case 'delete':
        busy=true
        try{await deleteEntry(original.id,lastDay(original));finish();await onDelete()}finally{busy=false}
        return
      case 'resume':return form()
      case 'discard':return exitEditor()
      case 'retryAppend':return edited()
      case 'save':return save()
    }
  }
  return {start,dismiss,act,pause,get active(){return !!draft}}
}
