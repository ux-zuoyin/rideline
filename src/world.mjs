import {gunzipSync} from 'fflate'

// Index border edges by horizontal bands rather than filling every interior cell
// of a country. One lookup only tests edges which can cross its eastward ray.
const bands=new Map(),nearby=new Map()
let points=[],bytes
export function setWorld(data){
 bytes=data;bands.clear();nearby.clear();points=[]
}
function append(map,key,value){
 if(!map.has(key))map.set(key,[])
 map.get(key).push(value)
}
function ensure(){
 if(!bytes)return
 const [countries,towns]=JSON.parse(new TextDecoder().decode(gunzipSync(bytes)))
 bytes=null
 for(const [code,[country,polygons]] of Object.entries(countries)){
  for(const rings of polygons){
   const obj={code,country,l:Infinity,r:-Infinity,edges:new Map()}
   for(const ring of rings){
    for(let i=2;i<ring.length;i+=2){ring[i]+=ring[i-2];ring[i+1]+=ring[i-1]}
    for(let i=0,j=ring.length-2;i<ring.length;j=i,i+=2){
     const x=ring[i],y=ring[i+1],a=ring[j],b=ring[j+1]
     obj.l=Math.min(obj.l,x);obj.r=Math.max(obj.r,x)
     if(y===b)continue
     const edge=[x,y,(a-x)/(b-y),b]
     for(let k=Math.min(y,b)>>12;k<=Math.max(y,b)>>12;k++)append(obj.edges,k,edge)
    }
   }
   for(const k of obj.edges.keys())append(bands,k,obj)
  }
 }
 for(const [code,name,x,y,pop] of towns){
  const p={code,name,x:x/1000,y:y/1000,rank:pop>=400000?0:pop>=85000?1:2}
  points.push(p);append(nearby,(x>>14)*1024+(y>>14),p)
 }
 points.sort((a,b)=>a.rank-b.rank)
}
export function townsForView(v){
 ensure()
 const radius=1600/v.k
 return points.filter(p=>Math.abs(p.x-v.x)<radius&&Math.abs(p.y-v.y)<radius)
}
function countryAt(x,y){
 ensure()
 const k=y>>12
 for(const item of bands.get(k)||[]){
  if(x<item.l||x>item.r)continue
  let inside=false
  for(const [a,b,m,d] of item.edges.get(k)){
   if((b>y)!==(d>y)&&x<a+(y-b)*m)inside=!inside
  }
  if(inside)return item
 }
}
export function outsideArea(x,y){
 const region=countryAt(x*1000,y*1000)
 if(!region)return null
 const {country,code}=region
 const gx=x*1000>>14,gy=y*1000>>14
 const radius=Math.min(15,4.1*Math.cosh(Math.PI*(1-y/2048)))
 let best=radius*radius,city=''
 for(let i=gx-1;i<=gx+1;i++)for(let j=gy-1;j<=gy+1;j++){
  for(const p of nearby.get(i*1024+j)||[]){
   if(p.code!==code)continue
   const dist=((x-p.x)**2+(y-p.y)**2)*(p.rank===0 ? .85 : 1)
   if(dist<best){best=dist;city=p.name}
  }
 }
 return {country,code,city,province:country,name:city,estimated:true}
}
