import {tilesFor,completeSet,assemble} from './coverage.mjs'
import {townsForView} from './world.mjs'
import {simplify} from './replay.mjs'
import {gunzipSync} from 'fflate'
import {VectorTile} from '@mapbox/vector-tile'
import {PbfReader} from 'pbf'
import {project,unproject} from './fit.mjs'
const tiles=[],cities=[],more=new Map(),bundled=new Map()
function register(block){
 const [z,x,y]=block,t=buildTile(block)
 tiles.push(t);bundled.set([z,x,y].join('-'),t)
}
const palette={dark:['#141618','#202225','#1c2220','#34383b','#414649','#3d4143','#484c4d','#515556','#686865','#747572','#383b3e','#4d5051','#505254','#c7c8c7','#8d9193'],
  night:['#0c1618','#112426','#123230','#25494b','#346162','#233c3d','#345153','#496163','#567374','#678283','#2b4143','#496566','#456466','#cededd','#8da9a6'],
  light:['#edeae4','#e4e1da','#d5dfd0','#b3cdd3','#9ab7bd','#d3d0cb','#d5cec2','#c1bbae','#bcb3a3','#aea595','#c2beb6','#a8a398','#a8a398','#373c40','#696960']}
const styling=[['built',1,0],['green',2,0],['river',4,.8],['water',3,0],['water',4,.65],['rail',10,.65],['boundary',11,.8],['minor',5,.46],['tertiary',6,.58],['secondary',7,.65],['primary',8,.82],['trunk',9,.98],['motorway',9,1.08]]
export let redraw=()=>{}
export function onmap(f){redraw=f}
const nameOf=n=>n==='浦东新区'?'浦东':n==='苏州工业园区'?'苏州园区':n.length>2&&!/(新区|园区)$/.test(n)?n.replace(/(市|县|区|镇)$/,''):n
function buildTile([z,x,y,data]){
 const size=2**(12-z), paths={}
 for(let k in data){
  let path=new Path2D()
  for(let p of data[k]){
   path.moveTo(p[0],p[1]);for(let i=2;i<p.length;i+=2)path.lineTo(p[i],p[i+1])
  }
  paths[k]=path
 }
 return {x:x*size,y:y*size,z,size,paths}
}
async function atlas(file,inline){
 if(inline)return Uint8Array.from(atob(inline),n=>n.charCodeAt(0))
 const response=await fetch(file)
 if(!response.ok)throw Error(file)
 return new Uint8Array(await response.arrayBuffer())
}
export async function loadRegion(){
 const [eu,cn]=await Promise.allSettled([atlas('rhine.bin',window.rhineBytes),atlas('yangtze.bin',window.atlasBytes)])
 if(eu.value)for(const block of JSON.parse(new TextDecoder().decode(gunzipSync(eu.value)))){
  for(const arr of Object.values(block[3]))for(const path of arr)for(let i=2;i<path.length;i++)path[i]+=path[i-2]
  register(block)
 }
 if(cn.value){
  const [shapes,names]=JSON.parse(new TextDecoder().decode(gunzipSync(cn.value)))
  for(let [name,x,y,type] of names)cities.push({name:nameOf(name),x,y,type,rank:['苏州市','上海市','无锡市','嘉兴市','常州市','湖州市'].includes(name)?0:/市$|县$/.test(name)?1:type==='city'?2:3})
  cities.sort((a,b)=>a.rank-b.rank)
  for(const block of shapes)register(block)
 }
 if(!eu.value||!cn.value)throw Error('区域底图未全部加载')
}
export function local([x,y]){return bundled.has('10-'+Math.floor(x/4)+'-'+Math.floor(y/4))}
export function near([x,y],rank=2,max=2.5){
 let best='',dist=max**2
 for(let p of cities){if(p.rank>rank)continue;const q=(p.x-x)**2+(p.y-y)**2;if(q<dist){dist=q;best=p.name}}
 return best
}
export function viewFor(rides,w,h,padX=.11,padY=.16){
 let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity
 for(let r of rides){let [x,y,X,Y]=r.box;minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,X);maxY=Math.max(maxY,Y)}
 if(!isFinite(minX))return {x:3426,y:1673.9,k:w/17}
 return {x:(minX+maxX)/2,y:(minY+maxY)/2,k:Math.min(w*(1-2*padX)/Math.max(.015,maxX-minX),h*(1-2*padY)/Math.max(.015,maxY-minY),16000)}
}
export function prepare(r){
 let a=Infinity,b=Infinity,A=-Infinity,B=-Infinity,dist=0; r.lines=[]
 for(let seg of r.segments){
  let last=null,arr=[]
  for(let [x,y] of seg){
   if(last)dist+=Math.hypot(x-last[0],y-last[1])
   last=[x,y];arr.push([x,y,dist])
   a=Math.min(a,x);b=Math.min(b,y);A=Math.max(A,x);B=Math.max(B,y)
  }
  r.lines.push(arr)
 }
 r.start=+new Date(r.start);r.length=dist;r.box=[a,b,A,B]
 if(!r.title){
  let pa=r.lines[0][0],pb=r.lines.at(-1).at(-1),p=near(pa),q=near(pb)
  let hour=new Date(r.start).getHours()
  r.title=p&&q&&p!==q?p+'至'+q:p?p+(hour<10?'晨骑':hour>=17?'夜骑':'骑行'):r.name.split('/').at(-1).replace(/\.fit$/i,'').slice(0,70)
 }
 return r
}
function paintTile(c,t,v,w,h,ink){
 let span=t.size*v.k,x=(t.x-v.x)*v.k+w/2,y=(t.y-v.y)*v.k+h/2
 if(x>w||x+span<0||y>h||y+span<0)return
 c.save();c.translate(x,y);let z=span/4096;c.scale(z,z);c.beginPath();c.rect(-.1,-.1,4096.2,4096.2);c.clip()
 for(let [key,idx,weight] of styling){
  const path=t.paths[key];if(!path)continue
  if(!weight){c.fillStyle=ink[idx];c.fill(path);continue}
  c.strokeStyle=ink[idx];c.lineWidth=(weight*Math.max(.62,Math.min(1.65,(v.k/66)**.28)))/z
  if(key==='boundary')c.setLineDash([4/z,5/z]);c.stroke(path)
  if(key==='boundary')c.setLineDash([])
 }
 c.restore()
}
export function posterLayout(rides,aspect,stats){
 const W=1080,H={'3:4':1440,'9:16':1920,'1:1':1080}[aspect],compact=H===1080,full=H===1920
 const y1=stats?(full?528:compact?229:345):110,y2=stats?(full?1246:compact?770:1093):H-100
 const mid=(y1+y2)/2,v=viewFor(rides,W,y2-y1,.097,.025)
 v.y+=(H/2-mid)/v.k
 return {W,H,compact,full,y1,y2,mid,v}
}
function bundledFrame(v,w,h){
 const full=completeSet(bundled,tilesFor(v,w,h,10,bundled.size))
 if(!full)return null
 // Higher detail layers only supplement a fully covered base.
 for(const z of [11,12]){
  const layer=completeSet(bundled,tilesFor(v,w,h,z,bundled.size))
  if(layer)full.push(...layer)
 }
 return full
}
export function base(c,v,w,h,theme,labels=false){
 let ink=palette[theme]
 c.save();c.fillStyle=ink[0];c.fillRect(0,0,w,h)
 c.lineJoin='round';c.lineCap='round'
 if(v.sheet){
  for(const tile of v.sheet)paintTile(c,tile,v,w,h,ink)
 }else{
  // Live navigation can paint incrementally. A printed sheet never takes this path.
  const useLocal=(!v.online||v.online<=10)&&bundledFrame(v,w,h)
  if(useLocal){
   for(const tile of useLocal)paintTile(c,tile,v,w,h,ink)
  }else{
   for(const tile of tiles)if(tile.z===10||v.k>=26)paintTile(c,tile,v,w,h,ink)
   if(v.online)for(const tile of more.values()){
    if(tile.z!==v.online)continue
    const span=tile.size*v.k,left=(tile.x-v.x)*v.k+w/2,top=(tile.y-v.y)*v.k+h/2
    if(left>w||top>h||left+span<0||top+span<0)continue
    c.fillStyle=ink[0];c.fillRect(left,top,span+.2,span+.2)
    paintTile(c,tile,v,w,h,ink)
   }
  }
 }
 c.restore()
 if(labels)mapLabels(c,v,w,h,theme,1)
}
export function labelPoints(v){
 const regional=townsForView(v)
 let names=cities.concat(regional)
 if(v.sheet)names=names.concat(v.sheet.flatMap(t=>t.labels||[]))
 else if(v.online)names=names.concat([...more.values()].filter(t=>t?.z===v.online).flatMap(t=>t.labels||[]).filter(p=>!cities.length||!local([p.x,p.y])||v.online>10))
 return names
}
export function mapLabels(c,v,w,h,theme,ratio=1,major=false){
 const used=[],ink=palette[theme],small=w<600,names=labelPoints(v),shown=new Set()
 c.save();c.lineJoin='round';c.textAlign='center';c.textBaseline='middle'
 for(let p of names){
  if(shown.has(p.name)||major&&p.rank>1||p.rank>=3&&v.k<142||p.rank===2&&v.k<26||v.k<10&&p.rank>0)continue
  let x=(p.x-v.x)*v.k+w/2,y=(p.y-v.y)*v.k+h/2
  let sz=(p.rank===0?21:p.rank===1?16:p.rank===2?13:12)*ratio*(small?.88:1)
  if(x<18||y<22||x>w-18||y>h-20)continue
  if(p.rank<=1){y-=sz*1.25}
  let dx=sz*p.name.length/2+10,dy=sz*.85
  if(x<dx||x>w-dx||y<dy||y>h-dy)continue
  if(used.some(([X,Y,W,H])=>Math.abs(x-X)<dx+W&&Math.abs(y-Y)<dy+H))continue
  shown.add(p.name);used.push([x,y,dx,dy])
  c.font=(p.rank<=1?650:500)+' '+sz+'px "PingFang SC","Microsoft YaHei",sans-serif'
  c.strokeStyle=ink[0];c.lineWidth=ratio*(p.rank<2?4.5:3)
  c.fillStyle=p.rank===0?(theme==='light'?'#191e1f':'#f4f6f5'):p.rank===1?ink[13]:ink[14]
  c.strokeText(p.name,x,y);c.fillText(p.name,x,y)
 }
 c.restore()
}
// Cache a single subpixel level per ride for panning large collections.
const previews=new WeakMap()
function mapLines(ride,scale){
 const level=2**Math.ceil(Math.log2(scale))
 const prior=previews.get(ride)
 if(prior?.level===level)return prior.lines
 const lines=ride.lines.map(pts=>simplify(pts,.4/level))
 previews.set(ride,{level,lines})
 return lines
}
export function lines(c,v,w,h,rides,color,glow,progress=1,weight=1,emphasis=null,markers=true){
 let total=rides.reduce((s,r)=>s+r.length,0),limit=progress*total
 c.save();c.lineCap='round';c.lineJoin='round'
 let pins=[],trail=new Path2D(),hot=new Path2D(),head,dx=w/2,dy=h/2
 for(let r of rides){
  if(limit<0)break
  let path=r===emphasis?hot:trail,l=Math.min(limit,r.length)
  const parts=rides.length>=50?mapLines(r,v.k):r.lines
  for(const seg of parts){
   let x0,y0,last,penX,penY
   for(const pt of seg){
    let x=(pt[0]-v.x)*v.k+dx,y=(pt[1]-v.y)*v.k+dy
    if(pt[2]>l){
     if(last){let q=(l-last[2])/(pt[2]-last[2]);head=[x0+(x-x0)*q,y0+(y-y0)*q];path.lineTo(...head)}
     break
    }
    if(!last){path.moveTo(x,y);penX=x;penY=y;if(seg===parts[0])pins.push([x,y])}
    else if(Math.abs(x-penX)+Math.abs(y-penY)>.55||pt===seg.at(-1)){path.lineTo(x,y);penX=x;penY=y}
    x0=x;y0=y;last=pt
   }
  }
  limit-=r.length
 }
 function stroke(p,alpha,mul){
  c.strokeStyle=color
  const lw=weight*mul*(rides.length>25?2.15:2.75)
  for(let [s,a] of (glow?[[5,.045],[3,.115],[1.75,.21],[1,1]]:[[1,1]])){c.lineWidth=lw*s;c.globalAlpha=a*alpha;c.stroke(p)}
 }
 stroke(trail,emphasis?.2:1,1)
 if(emphasis)stroke(hot,1,1.25)
 c.globalAlpha=1
 const mark=(x,y,r)=>{
  c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle='#101713';c.fill();c.strokeStyle=color;c.lineWidth=2*weight;c.stroke()
  c.beginPath();c.arc(x,y,r*.43,0,Math.PI*2);c.fillStyle='#fff';c.fill()
 }
 if(!emphasis&&markers){
  let seen=[]
  for(let [x,y] of pins){
    if(seen.length>=9||seen.some(([a,b])=>Math.hypot(x-a,y-b)<65*weight))continue
    if(x<0||x>w||y<0||y>h)continue
    seen.push([x,y]);mark(x,y,5.1*weight)
  }
 }
 if(head&&progress<1){c.shadowColor=color;c.shadowBlur=18*weight;mark(...head,8*weight)}
 c.restore()
}
let template
async function fetchTile({z,i,j,key},signal){
 const size=2**(12-z)
 if(!template){
  const res=await fetch('https://tiles.openfreemap.org/planet',{referrerPolicy:'no-referrer',signal,credentials:'omit'})
  if(!res.ok)throw Error()
  const url=(await res.json()).tiles[0]
  if(!url.startsWith('https://tiles.openfreemap.org/'))throw Error()
  template=url
 }
 signal?.throwIfAborted()
 const res=await fetch(template.replace('{z}',z).replace('{x}',i).replace('{y}',j),{referrerPolicy:'no-referrer',signal,credentials:'omit'})
 if(!res.ok)throw Error()
 let bytes=new Uint8Array(await res.arrayBuffer());if(bytes[0]===31&&bytes[1]===139)bytes=gunzipSync(bytes)
 signal?.throwIfAborted()
 if(!bytes.length)throw Error('空地图数据')
 const obj=new VectorTile(new PbfReader(bytes)).layers,geo={},labels=[]
 if(!Object.keys(obj).length)throw Error('地图缺少图层')
 for(let layer of ['landcover','landuse','water','waterway','transportation','boundary','place']){
   let a=obj[layer];if(!a)continue
   for(let n=0;n<a.length;n++){
    let f=a.feature(n),k=f.properties.class
    if(layer==='place'){
     if(!['city','town','village','suburb'].includes(k))continue
     let p=f.loadGeometry()[0][0],name=f.properties['name:zh']||f.properties.name
     if(name)labels.push({x:(i+p.x/a.extent)*size,y:(j+p.y/a.extent)*size,name:nameOf(name),rank:k==='city'?0:k==='town'?1:2})
     continue
    }
    if(layer==='landcover')k='green'
    if(layer==='landuse')k='built'
    if(layer==='transportation'&&['service','path','track'].includes(k))k='minor'
    if(layer==='water')k='water'
    if(layer==='waterway')k='river'
    if(layer==='boundary')k='boundary'
    if(!styling.some(row=>row[0]===k))continue
    for(let seg of f.loadGeometry())(geo[k]??=[]).push(seg.flatMap(p=>[p.x*4096/a.extent,p.y*4096/a.extent]))
   }
 }
 const tile={...buildTile([z,i,j,geo]),labels}
 more.set(key,tile)
 if(more.size>96)more.delete(more.keys().next().value)
 return tile
}
const zoomLevel=(v,density=420)=>Math.max(1,Math.min(14,Math.round(12+Math.log2(v.k/density))))
export async function loadOnline(v,w,h,signal=new AbortController().signal){
 const z=zoomLevel(v)
 const jobs=tilesFor(v,w,h,z).filter(t=>!more.has(t.key))
 v.online=z
 if(!jobs.length)return
 let received=0
 async function run(){
  while(jobs.length&&!signal.aborted){
   try{await fetchTile(jobs.shift(),signal);received++;redraw()}catch{}
  }
 }
 await Promise.all(Array.from({length:4},run))
 if(!signal.aborted&&!received)throw Error()
}
export async function prepareFrame(v,w,h,online,signal,report,preferLocal=false){
 signal.throwIfAborted()
 const fallback=bundledFrame(v,w,h),z=zoomLevel(v,320)
 if(fallback&&(preferLocal||!online||z<=10)){v.sheet=fallback;return}
 if(!online)throw Error('离线底图覆盖不足，请开启在线底图。')
 // Retry missing tiles first. A lower-resolution fallback is accepted only
 // when it covers the full sheet at a single, consistent zoom level.
 for(const level of [z,z-1]){
  if(level<1)break
  const timeout=AbortSignal.timeout(15000)
  const active=AbortSignal.any([signal,timeout])
  try{
   const sheet=await assemble(tilesFor(v,w,h,level),more,fetchTile,active,report)
   if(sheet){v.sheet=sheet;return}
  }catch{signal.throwIfAborted()}
  if(fallback)break
 }
 if(fallback){v.sheet=fallback;return}
 throw Error('底图未加载完整，请检查网络后重试。')
}
