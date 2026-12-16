import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const scope='https://example.org/Phoodo/'
const local=path=>readFileSync(new URL('../'+path,import.meta.url))
const url=path=>new URL(path,scope).href

function worker(failInstall=false){
  const events={},saved=new Map(),removed=[]
  let waiting=true,active=false
  const self={
    registration:{scope},
    addEventListener:(event,handler)=>events[event]=handler,
    skipWaiting:async()=>{waiting=false},
    clients:{claim:async()=>{active=true}}
  }
  const cache={
    addAll:async requests=>{
      for(const req of requests){
        assert.equal(req.cache,'reload')
        assert.ok(req.url.startsWith(scope))
        if(failInstall&&req.url===url('camera.js'))throw new Error('network unavailable')
        saved.set(req.url,local(req.url.slice(scope.length)||'index.html'))
      }
    },
    match:req=>saved.get(req.url)
  }
  const old='phoodo-'+scope+'-1.0.1'
  const caches={
    open:async()=>cache,
    keys:async()=>[old,'unrelated cache'],
    delete:async name=>removed.push(name)
  }
  runInNewContext(local('sw.js').toString(),{self,caches,URL,Request,fetch:()=>assert.fail('offline network access')})
  function trigger(event,request){
    let result
    const collect=p=>result=p
    events[event]({waitUntil:collect,respondWith:collect,request})
    return result
  }
  return {trigger,removed,old,state:()=>({active,waiting})}
}

test('An interrupted update does not activate or evict the working version',async()=>{
  const w=worker(true)
  await assert.rejects(w.trigger('install'),/network unavailable/)
  assert.deepEqual(w.state(),{active:false,waiting:true})
  assert.deepEqual(w.removed,[])
})

test('Offline launch from the installed icon includes camera code, UI and all module imports',async()=>{
  const w=worker()
  await w.trigger('install')
  await w.trigger('activate')
  assert.deepEqual(w.state(),{active:true,waiting:false})
  assert.deepEqual(w.removed,[w.old])
  const manifest=JSON.parse(local('app.webmanifest'))
  assert.equal(manifest.display,'standalone')
  const found=new Set([url(manifest.start_url),...manifest.icons.map(icon=>url(icon.src))])
  for(const link of found){
    const body=await w.trigger('fetch',new Request(link))
    assert.ok(body?.length,link)
    const refs=link.endsWith('.js')?/from ['"](.+?)['"]/g:
      link.endsWith('.css')?/url\(([^)]+)\)/g:
      link===scope?/(?:src|href)="([^"]+)"/g:null
    if(refs)for(const [,dep] of body.toString().matchAll(refs))found.add(new URL(dep,link).href)
  }
  assert.ok(found.has(url('camera.js')))
  assert.equal(w.trigger('fetch',new Request(url('journal.jpg'))),undefined)
})
