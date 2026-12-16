import test from 'node:test'
import assert from 'node:assert/strict'
import {usesSystemCamera,pickPhoto} from '../camera.js'

test('Prefer the system picker on iOS, including a standalone launch and desktop-mode iPad',()=>{
  assert.equal(usesSystemCamera({standalone:true}),true)
  assert.equal(usesSystemCamera({userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)'}),true)
  assert.equal(usesSystemCamera({platform:'MacIntel',maxTouchPoints:5}),true)
  assert.equal(usesSystemCamera({platform:'MacIntel',maxTouchPoints:0}),false)
  assert.equal(usesSystemCamera({platform:'Win32',maxTouchPoints:5}),false)
})

test('The tap opens a back camera picker synchronously. Cancel and retry keep no stale data',()=>{
  const shots=[]
  let current,clicks=0
  const parent={
    ownerDocument:{createElement:tag=>{
      assert.equal(tag,'input')
      return {
        dataset:{},
        setAttribute(k,v){this[k]=v},
        remove(){if(current===this)current=null},
        click(){assert.equal(current,this);clicks++}
      }
    }},
    querySelector:()=>current,
    append:input=>{current=input}
  }
  const start=(camera=true)=>pickPhoto(parent,camera,file=>shots.push(file))
  start()
  assert.equal(clicks,1)
  assert.deepEqual([current.type,current.accept,current.capture],['file','image/*','environment'])
  current.oncancel()
  assert.equal(current,null)
  start()
  current.files=[]
  current.onchange()
  assert.equal(shots.length,0)
  start()
  const abandoned=current
  start() // A picker can close without dispatching a cancel event.
  assert.notEqual(current,abandoned)
  const file=new File(['test camera'],'test.jpg',{type:'image/jpeg'})
  current.files=[file]
  current.onchange()
  assert.equal(current,null)
  assert.deepEqual(shots,[file])
  start(false)
  assert.equal(current.capture,undefined)
})
