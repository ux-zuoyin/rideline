import assert from 'node:assert/strict'
import {parseFit, unpack} from './fit.mjs'
import {zipSync,gunzipSync} from 'fflate'
import fs from 'node:fs'
import {setAreas,classify,areaAt} from './regions.mjs'
import {project} from './fit.mjs'
const binary=file=>fs.readFileSync(new URL(file+'.bin',import.meta.url))
setAreas(binary('areas'),binary('world'))
function u32(n){const b=Buffer.alloc(4);b.writeInt32LE(n);return [...b]}
function crc(bytes){let c=0;for(let b of bytes){c^=b;for(let i=0;i<8;i++)c=(c&1)?(c>>>1)^0xa001:c>>>1}return [c&255,c>>>8]}
function ride(t=7200,m=3600){
 let data=[64,0,0,20,0,3,253,4,134,0,4,133,1,4,133]
 for(let i=0;i<40;i++)data.push(0,...u32(1100000000+i),...u32(378400000+400*i),...u32(1435000000+500*i))
 data.push(65,0,0,18,0,5,2,4,134,5,1,0,7,4,134,9,4,134,59,4,134,1,...u32(1100000000),2,...u32(t*1000),...u32(2500000),...u32(m*1000))
 const bytes=[12,32,0,0,...u32(data.length),46,70,73,84,...data]
 return Uint8Array.from([...bytes,...crc(bytes)])
}
const [r]=parseFit(ride(),'test.fit')
assert.equal(r.km,25);assert.equal(r.seconds,3600);assert.equal(r.km*3600/r.seconds,25)
assert.equal(r.segments.length,1);assert.equal(r.segments[0].length,40)
const bytes=ride();bytes[55]^=77
assert.throws(()=>parseFit(bytes),/校验/)
assert.throws(()=>parseFit(new Uint8Array(3)))
const zipped=zipSync({'test.FIT':ride(),'ignore.doc':new Uint8Array(2),'__MACOSX/xx.fit':ride()})
assert.equal(unpack(zipped,'a.zip').length,1)
const [fallback]=parseFit(ride(7200,0));assert.equal(fallback.mode,'GPS 估算');assert.ok(fallback.seconds<7200)
console.log('FIT, CRC, ZIP and moving-time tests passed.')
if(process.argv[2]){
 const files=unpack(fs.readFileSync(process.argv[2]),process.argv[2])
 let all=files.flatMap(([n,b])=>parseFit(b,n)),sum=k=>all.reduce((n,r)=>n+r[k],0)
 console.log({count:all.length,unique:new Set(all.map(r=>r.id)).size,distance:sum('km'),movingSeconds:sum('seconds'),speed:sum('km')*3600/sum('seconds'),ascent:sum('up')})
}


import {prefersOnline,rememberOnline} from './preferences.mjs'
const saved=new Map()
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>saved.get(k)??null,setItem:(k,v)=>saved.set(k,v)}})
assert.equal(prefersOnline(),true)
assert.equal(rememberOnline(false),true)
assert.equal(prefersOnline(),false)
rememberOnline(true)
assert.equal(prefersOnline(),true)
assert.equal(saved.size,1)
Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw Error('Storage unavailable')}})
assert.equal(prefersOnline(),true)
assert.equal(rememberOnline(false),false)
console.log('Default online, opt-out, re-enable and restricted storage tests passed.')

import {choreography,trace} from './replay.mjs'
import {planFilm,nearestPins,seconds,rideType} from './film-plan.mjs'
import {prepare,viewFor} from './carto.js'
function verifyFilm(data){
 const rides=data.map(prepare)
 const plan=planFilm(rides)
 assert.equal(plan.parts[0].kind,'opening')
 assert.equal(plan.parts.at(-1).kind,'closing')
 assert.equal(plan.parts.at(-1).end,seconds*60)
 const groups=plan.parts.slice(1,-1)
 assert.ok(groups.length<=6&&groups.length>0)
 assert.deepEqual(groups.flatMap(p=>p.rides.map(r=>r.id)).sort(),rides.map(r=>r.id).sort())
 assert.equal(groups.reduce((s,p)=>s+p.stats.moving,0),plan.stats.moving)
 assert.ok(Math.abs(groups.reduce((s,p)=>s+p.stats.km,0)-plan.stats.km)<1e-6)
 for(let i=1;i<plan.parts.length;i++)assert.equal(plan.parts[i].start,plan.parts[i-1].end)
 for(const group of groups){
  const scene=choreography(group.rides,viewFor(group.rides,1080,820).k)
  assert.equal(scene.length,group.rides.length)
  const path={moveTo(){},lineTo(){}}
  for(const r of scene)for(const t of [0,.075,.3,.75,1]){
   const p=trace(r.parts,t*r.length,path,path,.1)
   assert.ok(p&&p.every(Number.isFinite))
   if(t===1)assert.deepEqual(p.slice(0,2),r.parts.at(-1).at(-1).slice(0,2))
  }
 }
 console.log('Film timeline:',plan.count,'groups,',rides.length,'rides,',seconds,'seconds')
 return plan
}
const sample=JSON.parse(fs.readFileSync(new URL('demo.json',import.meta.url)))
verifyFilm(sample)
verifyFilm(sample.slice(0,1))
assert.throws(()=>planFilm([]))
if(process.argv[2]){
 const plan=verifyFilm(unpack(fs.readFileSync(process.argv[2]),process.argv[2]).flatMap(([name,b])=>parseFit(b,name)))
 console.log(plan.parts.map(s=>[s.kind,s.rides.length,s.stats.km.toFixed(2)]))
}
const steps=[]
const mock={moveTo(...p){steps.push(['M',...p])},lineTo(...p){steps.push(['L',...p])}}
const parts=[[[0,0,0],[1,0,1]],[[5,0,1],[7,0,3]]]
assert.deepEqual(trace(parts,2,mock,null,0),[6,0])
assert.deepEqual(steps,[['M',0,0],['L',1,0],['M',5,0],['L',6,0]])
assert.deepEqual(trace(parts,.5,mock,null,0),[.5,0])

// City allocation, return journeys, short excursions at a border, and large workloads.
const fake=(id,coords)=>prepare({id,title:'测试',km:25,seconds:3600,start:Date.UTC(2025,0,1)+id*3600000,segments:[coords.map(([x,y])=>project(x,y))]})
const roundTrip=[[121.43,31.31],[121.16,31.44],[121.06,31.54],[121.16,31.44],[121.43,31.31]]
const otherWay=[[121.06,31.54],[121.43,31.31]]
const sameCity=[[121.45,31.22],[121.46,31.24]]
const localRide=fake(0,sameCity)
const demoCross=[fake(1,roundTrip),fake(2,otherWay),localRide]
assert.deepEqual(classify(demoCross[0]).cities.map(c=>c.name).sort(),['上海','苏州'])
const tripFilm=planFilm(demoCross)
assert.equal(tripFilm.count,2)
assert.equal(tripFilm.parts.find(s=>s.type==='cross').rides.length,2)
assert.equal(tripFilm.stats.km,75)
const suzhou=fake(3,[[120.632,31.302],[120.638,31.305]])
const cityMarker=planFilm(demoCross.concat(suzhou)).pins.find(p=>p.n==='苏州')
assert.deepEqual(cityMarker.pt,classify(suzhou).primary.pt)
assert.deepEqual(nearestPins(demoCross.concat(suzhou)),planFilm(demoCross.concat(suzhou)).pins)
const onlyCrossing=planFilm(demoCross.slice(0,2))
assert.equal(onlyCrossing.count,1)
assert.equal(onlyCrossing.parts[1].type,'cross')
for(const [x,y,n] of [[121.475,31.231,'上海'],[120.618,31.307,'苏州'],[116.39,39.91,'北京'],[120.155,30.265,'杭州'],[113.264,23.13,'广州'],[114.058,22.544,'深圳'],[104.06,30.67,'成都'],[106.55,29.56,'重庆'],[118.79,32.061,'南京']]){
 assert.equal(areaAt(...project(x,y))?.city,n)
}
const repeated=(num,coords)=>Array.from({length:num},(_,i)=>fake(i,coords[i%coords.length]))
const neighborhoods=[sameCity,[[121.43,31.38],[121.431,31.39]],[[121.59,31.204],[121.62,31.202]]]
assert.equal(planFilm(repeated(40,neighborhoods)).count,1)
assert.ok(planFilm(repeated(41,neighborhoods)).count>1)
assert.equal(planFilm(repeated(1000,[sameCity])).count,1)
const annual=planFilm(repeated(1000,[...neighborhoods,roundTrip]))
assert.ok(annual.count>=3&&annual.count<=6)
assert.equal(annual.parts.find(s=>s.type==='cross').rides.length,250)
assert.equal(new Set(annual.parts.slice(1,-1).flatMap(g=>g.rides)).size,1000)
const manyPlaces=[[116.39,39.91],[120.155,30.265],[113.264,23.13],[114.058,22.544],[104.06,30.67],[106.55,29.56],[118.79,32.061]]
const several=planFilm(demoCross.concat(manyPlaces.map(([x,y],i)=>fake(i+20,[[x,y],[x+.001,y+.001]]))))
assert.equal(several.count,6)
assert.equal(several.parts.filter(p=>p.type==='cross').length,1)
assert.ok(several.parts.some(p=>p.type==='region'))
assert.equal(several.parts.slice(1,-1).reduce((n,s)=>n+s.rides.length,0),10)
const thousand=Array.from({length:1000},(_,i)=>[i+'.fit',new Uint8Array([0])])
assert.equal(unpack(zipSync(Object.fromEntries(thousand),{level:0}),'many.zip').length,1000)
assert.throws(()=>unpack(zipSync(Object.fromEntries(Array.from({length:2001},(_,i)=>[i+'.fit',new Uint8Array([0])])),{level:0}),'many.zip'),/2,000/)
console.log('City, district, intercity, 1,000-ride and archive-limit checks passed.')

// Realistic, fictional international trips from the same bundled data the site serves.
const europe=JSON.parse(new TextDecoder().decode(gunzipSync(binary('journeys'))))
const abroad=verifyFilm(europe)
assert.equal(new Set(abroad.rides.map(r=>r.id)).size,130)
assert.equal(abroad.places.length,27)
assert.deepEqual(abroad.countries.slice().sort(),['列支敦士登','奥地利','法国','瑞士','德国'].sort())
assert.equal(abroad.stats.km.toFixed(2),'6554.83')
assert.equal(abroad.stats.moving,924484)
const inter=abroad.rides.filter(r=>rideType(r)==='international')
assert.equal(inter.length,44)
assert.equal(inter.filter(r=>classify(r).countries.length===3).length,7)
assert.equal(abroad.rides.filter(r=>rideType(r)==='cross').length,23)
assert.equal(abroad.rides.filter(r=>rideType(r)==='local').length,63)
const severalDomestic=planFilm(abroad.rides.filter(r=>rideType(r)==='cross'))
assert.equal(severalDomestic.count,4)
assert.equal(severalDomestic.parts.slice(1,-1).reduce((a,b)=>a+b.rides.length,0),23)
const crossOnly=planFilm(inter)
assert.equal(crossOnly.count,6)
assert.equal(new Set(crossOnly.parts.slice(1,-1).map(p=>p.title)).size,6)
for(const s of abroad.parts.slice(1,-1)){
 assert.ok(s.rides.every(r=>rideType(r)===(s.type==='country'?'local':s.type)))
}
const mixed=planFilm([localRide,...inter])
assert.equal(mixed.count,6)
assert.ok(mixed.parts.slice(1,-1).some(p=>p.title==='上海'))
assert.equal(mixed.parts.slice(1,-1).flatMap(p=>p.rides).length,45)
for(const [x,y,n] of [[2.34,48.86,'法国'],[-74,40.73,'美国'],[139.7,35.68,'日本'],[8.54,47.38,'瑞士'],[121.44,31.23,'中国']]){
 assert.equal(areaAt(...project(x,y))?.country,n)
}
console.log('Country, city, international, three-country and mixed selection checks passed.')

// The complete poster crop must fit one map level, including the regions behind
// the headline and numbers. Test the real data files without any online tiles.
import {tilesFor,completeSet,assemble} from './coverage.mjs'
import {posterLayout} from './carto.js'
import {measure,cameraBounds} from './film-draw.js'
const offlineTiles=new Map()
for(const [z,x,y,geo] of [...JSON.parse(new TextDecoder().decode(gunzipSync(binary('rhine')))),...JSON.parse(new TextDecoder().decode(gunzipSync(binary('yangtze'))))[0]]){
 if(z===10){
  assert.ok(Object.values(geo).some(paths=>paths.length))
  offlineTiles.set([z,x,y].join('-'),geo)
 }
}
assert.equal(offlineTiles.size,326)
for(const selected of [abroad.rides,inter,sample]){
 for(const aspect of ['3:4','9:16','1:1'])for(const stats of [true,false]){
  const {W,H,v}=posterLayout(selected,aspect,stats)
  const need=tilesFor(v,W,H,10)
  assert.ok(completeSet(offlineTiles,need),aspect+' has gaps')
  if(selected===abroad.rides&&aspect==='3:4'&&stats)assert.equal(need.length,143)
 }
 for(const shot of planFilm(selected).parts){
  const [w,h]=cameraBounds(shot)
  assert.ok(completeSet(offlineTiles,tilesFor(measure(shot),w,h,10)),shot.title+' map incomplete')
 }
}
const needed=tilesFor({x:4,y:4,k:1},8,8,10)
assert.equal(needed.length,4)
const onlineCache=new Map([[needed[0].key,needed[0]]])
const requests=[],signal=new AbortController().signal
const loaded=await assemble(needed,onlineCache,async tile=>{
 requests.push(tile.key)
 if(tile===needed[1]&&requests.filter(k=>k===tile.key).length===1)throw Error('retry')
 return tile
},signal)
onlineCache.clear()
assert.deepEqual(loaded,needed)
assert.equal(requests.length,4)
assert.equal(await assemble(needed,onlineCache,async tile=>tile===needed[1]?null:tile,signal),null)
const obsolete=new AbortController()
await assert.rejects(assemble(needed,onlineCache,async tile=>{obsolete.abort();return tile},obsolete.signal),{name:'AbortError'})
console.log('Full sheet coverage, camera bounds, cache eviction, retry, missing tiles and cancellation passed.')
