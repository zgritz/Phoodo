// Local, scanline-based EAN fallback for browsers without BarcodeDetector.
// Each symbol has four alternating runs with total length of seven modules.
const left=['3211','2221','2122','1411','1132','1231','1114','1312','1213','3112']
const parity=['LLLLLL','LLGLGG','LLGGLG','LLGGGL','LGLLGG','LGGLLG','LGGGLL','LGLGLG','LGLGGL','LGGLGL']
export function validCode(s){
  if(!/^(?:\d{8}|\d{12,13})$/.test(s)) return false
  return Array.from(s).reverse().reduce((a,x,k)=>a+Number(x)*(k%2?3:1),0)%10===0
}
function symbol(widths,start,canG){
  let total=0
  for(let k=0;k<4;k++) total+=widths[start+k]
  let best=1.35,digit='',type=''
  for(let i=0;i<(canG?20:10);i++){
    let dist=0
    for(let j=0;j<4;j++){
      const target=left[i%10][i<10?j:3-j]
      dist+=(widths[start+j]*7/total-target)**2
    }
    if(dist<best){best=dist;digit=String(i%10);type=i<10?'L':'G'}
  }
  return [digit,type]
}
function decode(widths,offset,n){
  const center=offset+3+4*n,end=center+5+4*n
  if(end+3>widths.length)return
  for(const start of [offset,center,end]){
    const sample=widths.slice(start,start+(start===center?5:3))
    if(Math.max(...sample)>Math.min(...sample)*2.6)return
  }
  let s='',mask=''
  for(let k=0;k<n;k++){
    const [d,t]=symbol(widths,offset+3+4*k,n===6)
    if(!d)return
    s+=d; mask+=t
  }
  if(n===6){
    const first=parity.indexOf(mask)
    if(first<0)return
    s=first+s
  }
  for(let k=0;k<n;k++){
    const [d]=symbol(widths,center+5+4*k,false)
    if(!d)return
    s+=d
  }
  if(validCode(s))return s
}
export function scanLine(values){
  let min=255,max=0
  for(const v of values){min=Math.min(min,v);max=Math.max(max,v)}
  if(max-min<48)return
  for(const f of [0.5,0.38,0.62]){
    const limit=min+(max-min)*f
    const widths=[0]
    let black=false
    for(const v of values){
      if((v<limit)!==black){black=!black;widths.push(0)}
      widths[widths.length-1]++
    }
    if(black)widths.push(0)
    for(let direction=0;direction<2;direction++){
      if(direction)widths.reverse()
      for(let j=1;j+43<=widths.length;j+=2){
        if(widths[j-1]<widths[j]*2.6)continue
        for(const n of [6,4]){
          if(widths[j+11+8*n]<widths[j+10+8*n]*2.6)continue
          const number=decode(widths,j,n)
          if(number)return number
        }
      }
    }
  }
}
let native
export async function readCode(canvas){
  if('BarcodeDetector' in globalThis && native!==false){
    try{
      native??=new BarcodeDetector({formats:['ean_13','ean_8','upc_a']})
      const [hit]=await native.detect(canvas)
      if(hit&&validCode(hit.rawValue))return hit.rawValue
    }catch{native=false}
  }
  const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height
  const votes=new Map()
  for(const vertical of [false,true]){
    for(const p of [0.50,0.48,0.52,0.46,0.54,0.44,0.56,0.42,0.58,0.4,0.6]){
      const {data}=vertical?ctx.getImageData(Math.floor(w*p),0,1,h):ctx.getImageData(0,Math.floor(h*p),w,1)
      const gray=new Uint8Array(data.length/4)
      for(let j=0;j<gray.length;j++)gray[j]=(data[j*4]+data[j*4+1]*2+data[j*4+2])/4
      const val=scanLine(gray)
      if(val){
        if(votes.has(val))return val
        votes.set(val,1)
      }
    }
  }
  return ''
}
