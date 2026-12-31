import {outsideArea,setWorld} from './world.mjs'
import {gunzipSync} from 'fflate'
import {unproject} from './fit.mjs'

// Compact, simplified administrative boundaries in the same Web Mercator coordinates
// as the FIT tracks. The spatial index and per-ride summaries live in this tab only.
let packed,grid,cache=new WeakMap()
export function setAreas(data,world){setWorld(world);packed=data;grid=null;cache=new WeakMap()}
const short=s=>s.replace(/(特别行政区|壮族自治区|回族自治区|维吾尔自治区|自治区)$/,'').replace(/(省|市)$/,'')
const districtName=s=>s==='浦东新区'?'浦东':s.length>2&&!s.endsWith('新区')?s.replace(/[区市县]$/,''):s
const key=(i,j)=>i*2048+j
function index(){
 grid=new Map()
 if(!packed)return
 const dataset=JSON.parse(new TextDecoder().decode(gunzipSync(packed)))
 for(const [province,city,district,shapes] of dataset){
  const area={code:"CHN",country:"中国",city:short(city),province:short(province),name:districtName(district),county:district!==city&&district.endsWith('市')}
  for(const rings of shapes){
   let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity
   const polygons=rings.map(raw=>{
    const p=Int32Array.from(raw)
    for(let i=0;i<p.length;i+=2){
     if(i){p[i]+=p[i-2];p[i+1]+=p[i-1]}
     l=Math.min(l,p[i]);r=Math.max(r,p[i]);t=Math.min(t,p[i+1]);b=Math.max(b,p[i+1])
    }
    return p
   })
   const box={l,r,t,b,polygons,area}
   for(let i=l>>12;i<=r>>12;i++)for(let j=t>>12;j<=b>>12;j++){
    const k=key(i,j)
    if(!grid.has(k))grid.set(k,[])
    grid.get(k).push(box)
   }
  }
 }
}
export function areaAt(x,y){
 if(!grid)index()
 x*=1000;y*=1000
 const list=grid.get(key(x>>12,y>>12))
 if(!list)return outsideArea(x/1000,y/1000)
 for(const {l,r,t,b,polygons,area} of list){
  if(x<l||x>r||y<t||y>b)continue
  let inside=false
  for(const p of polygons){
   for(let i=0,j=p.length-2;i<p.length;j=i,i+=2){
    if((p[i+1]>y)!==(p[j+1]>y)&&x<(p[j]-p[i])*(y-p[i+1])/(p[j+1]-p[i+1])+p[i])inside=!inside
   }
  }
  if(inside)return area
 }
 return outsideArea(x/1000,y/1000)
}
const xy=([x,y])=>[x,y]
const top=map=>[...map.values()].sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name,'zh'))
function add(map,name,pt,props){
 let item=map.get(name)
 if(!item){
  item={...props,name,count:0,x:0,y:0,pt}
  map.set(name,item)
 }
 item.x+=(pt[0]-item.x)/++item.count
 item.y+=(pt[1]-item.y)/item.count
 if(Math.hypot(pt[0]-item.x,pt[1]-item.y)<Math.hypot(item.pt[0]-item.x,item.pt[1]-item.y))item.pt=pt
 return item
}
export function classify(ride){
 if(cache.has(ride))return cache.get(ride)
 const first=ride.lines[0][0],km=ride.km,projected=ride.length
 const approx=projected*Math.cos(unproject(first)[1]*Math.PI/180)*40075/4096
 const samples=Math.min(640,Math.max(10,Math.ceil(approx/.22)))
 const cities=new Map(),areas=new Map(),countries=new Map()
 let n=0,last='',run=0,nation='',streak=0
 const step=projected/samples
 // Distance samples have equal weights even if a device records more often while stopped.
 // A new segment restarts the pen, so a GPS outage contributes no inferred journey.
 for(const seg of ride.lines){
  last='';run=0;nation='';streak=0
  for(let i=1;i<seg.length&&n<samples;i++){
   const a=seg[i-1],b=seg[i]
   if(b[2]<=a[2])continue
   while(n<samples&&(n+.5)*step<=b[2]){
    const f=Math.max(0,Math.min(1,((n+.5)*step-a[2])/(b[2]-a[2])))
    n++
    const x=a[0]+(b[0]-a[0])*f,y=a[1]+(b[1]-a[1])*f
    const area=areaAt(x,y)
    if(!area){run=streak=0;last=nation='';continue}
    const pt=[x,y]
    const state=add(countries,area.country,pt,{code:area.code,longest:0})
    streak=nation===area.code?streak+1:1;nation=area.code
    state.longest=Math.max(state.longest,streak)
    if(!area.city){last='';run=0;continue}
    const key=area.code+'/'+area.city
    const city=add(cities,key,pt,{country:area.country,province:area.province,longest:0,estimated:area.estimated})
    city.name=area.city
    run=last===key?run+1:1;last=key
    city.longest=Math.max(city.longest,run)
    if(!area.estimated)add(areas,key+'/'+area.name,pt,{area})
   }
  }
 }
 const minKm=Math.min(3,Math.max(.8,km*.06))
 const valid=(a,threshold)=>a.count*km/samples>=threshold&&a.longest*km/samples>=Math.min(1,threshold)
 const nations=top(countries).filter((c,i)=>i===0||valid(c,minKm))
 const significant=top(cities).filter(c=>nations.some(n=>n.name===c.country))
  .filter((c,i)=>i===0||valid(c,c.estimated?Math.max(minKm,Math.min(10,km*.17)):minKm))
 const local=top(areas).filter(a=>significant.some(c=>c.name===a.area.city))
 const primary=significant[0],area=local.find(d=>d.area.city===primary?.name)
 const counties=local.filter(d=>d.area.county&&d.count*km/samples>=Math.min(1,km*.1))
 const result={ride,countries:nations.map(n=>n.name),cities:significant,counties,primary,area,point:primary?.pt||nations[0]?.pt||xy(first)}
 cache.set(ride,result)
 return result
}
