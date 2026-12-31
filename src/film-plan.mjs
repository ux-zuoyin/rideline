import {classify} from './regions.mjs'
export const seconds=12
export const maxChapters=6,splitAfter=40
export function figures(rides){
 const km=rides.reduce((n,r)=>n+r.km,0)
 const moving=rides.reduce((n,r)=>n+r.seconds,0)
 return {km,moving,speed:moving>0&&rides.every(r=>r.seconds>0)?km*3600/moving:0}
}
const bySize=(a,b)=>b.rows.length-a.rows.length||b.km-a.km||a.name.localeCompare(b.name,'zh')
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
function bucket(name,rows,place){
 const n=rows.length
 return {name,rows,x:rows.reduce((s,r)=>s+r.point[0],0)/n,y:rows.reduce((s,r)=>s+r.point[1],0)/n,km:rows.reduce((s,r)=>s+r.ride.km,0),place}
}
function divide(rows,field){
 const bins=new Map()
 for(const row of rows){
  const name=field(row)
  if(!bins.has(name))bins.set(name,[])
  bins.get(name).push(row)
 }
 return Array.from(bins,([name,group])=>bucket(name,group)).sort(bySize)
}
function section(rows,title,city,kind,tilt,locations){
 const rides=rows.map(r=>r.ride).sort((a,b)=>a.start-b.start)
 return {kind:'chapter',type:kind,title,city,tilt,rides,stats:figures(rides),locations}
}
// Allocate extra chapters to busy cities only if several areas have enough rides.
// Small neighbouring districts stay with the closest well-represented one.
function splitCity(group){
 const parts=divide(group.rows,r=>r.area?.area.name||group.name)
 const seeds=parts.slice(0,group.slots).map(p=>({...p,rows:p.rows.slice()}))
 if(seeds.length===1){
  return [section(group.rows,group.name,group.rows.some(row=>row.primary)?'同城骑行':'地区骑行','city',-4,[group.name])]
 }
 for(const p of parts.slice(seeds.length)){
  const nearest=seeds.reduce((a,b)=>dist(p,b)<dist(p,a)?b:a)
  nearest.rows.push(...p.rows)
 }
 return seeds.sort(bySize).map((p,i)=>{
  const areas=divide(p.rows,r=>r.area?.area.name||p.name).map(a=>a.name)
  return section(p.rows,p.name+(areas.length>1?'一带':''),group.name,'district',i%2?4:-5,areas)
 })
}
function consolidate(groups,limit){
 const keep=groups.slice(0,limit).map(g=>({...g,slots:1,members:[g]}))
 // Retain the most-ridden destinations and fold other cities into their closest
 // destination, preferring the same province. Cross-city rides never enter this pass.
 for(const other of groups.slice(limit)){
  const cost=a=>dist(other,a)*(other.province&&a.province===other.province ? .55 : 1)
  const neighbor=keep.reduce((a,b)=>cost(b)<cost(a)?b:a)
  neighbor.members.push(other)
 }
 let slots=limit-keep.length
 for(const g of keep){
  const threshold=Math.max(3,Math.ceil(g.rows.length*.025))
  const candidates=divide(g.rows,r=>r.area?.area.name||'').filter(p=>p.name&&p.rows.length>=threshold)
  g.cap=Math.min(Math.ceil(g.rows.length/splitAfter),candidates.length)
 }
 while(slots>0){
  const next=keep.filter(g=>g.slots<g.cap).sort((a,b)=>b.rows.length/b.slots-a.rows.length/a.slots)[0]
  if(!next)break
  next.slots++;slots--
 }
 return keep.flatMap(g=>{
  if(g.members.length===1)return splitCity(g)
  const cities=g.members.map(b=>b.name)
  const title=cities.length===2?cities.join(' · '):g.name+'等'+cities.length+'城'
  return [section(g.members.flatMap(b=>b.rows),title,'邻近城市','region',0,cities)]
 })
}
function summary(rows){
 const counts=new Map(),counties=new Map(),nations=new Map()
 function visit(map,name,record,local=false){
  if(!map.has(name))map.set(name,{name,n:0,pts:[],locals:[]})
  const seen=map.get(name)
  seen.n++;seen.pts.push(record.pt)
  if(local)seen.locals.push(record.pt)
 }
 for(const row of rows){
  for(const name of row.countries)visit(nations,name,{pt:row.point})
  for(const city of row.cities)visit(counts,city.name,city,row.cities.length===1)
  for(const p of row.counties)visit(counties,p.area.name,p)
 }
 const ordered=m=>[...m.values()].sort((a,b)=>b.n-a.n||a.name.localeCompare(b.name,'zh'))
 const cities=ordered(counts),small=ordered(counties).filter(a=>!counts.has(a.name))
 const places=cities.map(c=>c.name),extra=small.map(d=>d.name),countries=ordered(nations).map(n=>n.name)
 const pins=[]
 const candidates=[...cities,...small]
 const selected=[]
 // Spread city labels across the overview when many places are close together.
 while(selected.length<5&&candidates.length){
  const score=item=>item.n**.42*Math.min(16,...selected.map(p=>Math.hypot(item.pts[0][0]-p.pts[0][0],item.pts[0][1]-p.pts[0][1])))
  const best=selected.length&&cities.length>5?candidates.reduce((a,b)=>score(a)<score(b)?b:a):candidates[0]
  selected.push(best);candidates.splice(candidates.indexOf(best),1)
 }
 for(const item of selected){
  // A frequent border crossing should not pull a city marker away from local rides.
  const pts=item.locals.length?item.locals:item.pts
  const x=pts.reduce((n,p)=>n+p[0],0)/pts.length,y=pts.reduce((n,p)=>n+p[1],0)/pts.length
  const distance=p=>(p[0]-x)**2+(p[1]-y)**2
  const pt=pts.reduce((a,b)=>distance(b)<distance(a)?b:a)
  const [dx,dy]=[[-111,104],[55,120],[-92,-64],[45,76],[61,-73]][pins.length]
  pins.push({n:item.name,pt,dx,dy})
 }
 return {places,extra,pins,countries}
}
export function nearestPins(rides){return summary(rides.map(classify)).pins}
export function rideType(ride){
 const row=classify(ride)
 return row.countries.length>1?'international':row.cities.length>1?'cross':row.cities.length?'local':'unknown'
}
function internationalChapters(rows,slots){
 if(!rows.length)return []
 const groups=divide(rows,row=>row.countries.slice().sort().join('/'))
 const bundles=groups.length<=slots?groups.map(g=>g.rows):[...groups.slice(0,slots-1).map(g=>g.rows),groups.slice(slots-1).flatMap(g=>g.rows)]
 return bundles.map((r,i)=>{
  const names=summary(r).countries,combined=groups.length>slots&&i===slots-1
  const pairOrTrio=!combined&&names.length<=3
  const title=pairOrTrio?names.join(' / '):bundles.length===1?'跨国骑行':'其他跨国路线'
  const label=pairOrTrio?'跨国骑行':'途经 '+names.length+' 个国家和地区'
  return section(r,title,label,'international',-4,names)
 })
}
function multiNation(rows,limit){
 const groups=divide(rows,r=>r.countries[0]||'其他地区')
 const keep=groups.length<=limit?groups:groups.slice(0,limit-1).concat(bucket('其他地区',groups.slice(limit-1).flatMap(g=>g.rows)))
 return keep.map(g=>{
  const {places}=summary(g.rows)
  const subtitle=places.length>2?places[0]+'等 '+places.length+' 城':places.join(' · ')||'骑行足迹'
  return section(g.rows,g.name,subtitle,'country',-3,places)
 })
}
export function planFilm(data,place=()=>null){
 if(!data.length)throw Error('请先选择骑行记录')
 const rides=data.slice().sort((a,b)=>a.start-b.start)
 const rows=rides.map(classify)
 const {places,extra,pins,countries}=summary(rows)
 const overseas=rows.filter(r=>r.countries.length>1)
 const domestic=rows.filter(r=>r.countries.length<=1)
 const inTown=domestic.filter(r=>r.cities.length<=1),cross=domestic.filter(r=>r.cities.length>1)
 const fallback=[]
 const locals=divide(inTown,row=>{
  if(row.primary)return row.primary.name
  if(row.countries.length)return row.countries[0]+' · 其他地区'
  const locality=place(row.point)
  if(locality)return locality
  // When no boundary or label is available, keep nearby records together without
  // guessing an administrative name or labelling the ride as cross-city.
  const [x,y]=row.point
  let found=fallback.findIndex(p=>Math.hypot(x-p[0],y-p[1])<4)
  if(found<0)found=fallback.push([x,y])-1
  return '地区 '+String(found+1).padStart(2,'0')
 })
 for(const g of locals)g.province=g.rows[0].primary?.province
 const limit=maxChapters-Number(cross.length>0)-Number(overseas.length>0)
 const shots=countries.length>1&&locals.length>limit?multiNation(inTown,limit):consolidate(locals,limit)
 if(cross.length){
  const slots=maxChapters-shots.length-Number(overseas.length>0)
  const byCountry=divide(cross,r=>r.countries[0]||'其他地区')
  const split=byCountry.length>1&&byCountry.length<=slots
  const groups=split?byCountry:[bucket('',cross)]
  for(const {rows:group,name} of groups){
   const names=summary(group).places
   const title=split?name+'跨城':names.length===2?names.join(' / '):'跨城骑行'
   const subtitle=split&&names.length===2?names.join(' · '):names.length===2?'跨城骑行':'途经 '+names.length+' 座城市'
   const box=group.reduce((v,r)=>[Math.min(v[0],r.ride.box[0]),Math.min(v[1],r.ride.box[1]),Math.max(v[2],r.ride.box[2]),Math.max(v[3],r.ride.box[3])],[Infinity,Infinity,-Infinity,-Infinity])
   const tilt=box[2]-box[0]>1.45*(box[3]-box[1])?-26:-2
   shots.push(section(group,title,subtitle,'cross',tilt,names))
  }
 }
 shots.push(...internationalChapters(overseas,maxChapters-shots.length))
 if(rides.length===1&&rides[0].title&&!/\.fit$|^ride[-_]|^\d{8}/i.test(rides[0].title)){
  shots[0].title=Array.from(rides[0].title).slice(0,13).join('')
 }
 const title=countries.length>1?countries.length+' 国'+(places.length?' · '+places.length+' 城':'足迹'):places.length>2?places.length+' 城足迹':places.join(' / ')||(rides.length===1?shots[0].title:'骑行足迹')
 const total={title,rides,stats:figures(rides),pins,places,extra,countries,tilt:0}
 const cut=i=>Math.round(80+i*480/shots.length)
 const parts=[{...total,kind:'opening',start:0,end:80},
  ...shots.map((s,i)=>({...s,index:i,start:cut(i),end:cut(i+1)})),
  {...total,kind:'closing',start:560,end:720}]
 return {...total,parts,count:shots.length}
}
