// Home Screen apps on iOS may lose getUserMedia permission on every cold start.
// iPadOS can identify itself as a Mac when requesting the desktop site.
export function usesSystemCamera(device){
  return device.standalone===true || /iPhone|iPad|iPod/.test(device.userAgent) ||
    (device.platform==='MacIntel' && device.maxTouchPoints>1)
}

// Invoke this synchronously from a tap. Keep the input outside the replaceable
// journal so a visibilitychange during the system picker cannot detach it.
export function pickPhoto(parent,fromCamera,receive){
  parent.querySelector('[data-photo-picker]')?.remove()
  const input=parent.ownerDocument.createElement('input')
  input.type='file'
  input.accept='image/*'
  if(fromCamera)input.setAttribute('capture','environment')
  input.hidden=true
  input.dataset.photoPicker=''
  parent.append(input)
  input.oncancel=()=>input.remove()
  input.onchange=()=>{
    const file=input.files?.[0]
    input.remove()
    if(file)receive(file)
  }
  input.click()
}
