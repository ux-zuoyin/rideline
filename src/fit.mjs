import {unzipSync,gunzipSync} from 'fflate'
export const project=(lng,lat)=>[(lng+180)/360*4096,(1-Math.asinh(Math.tan(Math.max(-85.05,Math.min(85.05,lat))*Math.PI/180))/Math.PI)*2048]
export const unproject=([x,y])=>[x*360/4096-180,Math.atan(Math.sinh(Math.PI*(1-y/2048)))*180/Math.PI]
function check(b,end){
 let crc=0
 for(let i=0;i<end;i++){
   crc^=b[i]
   for(let j=0;j<8;j++)crc=(crc&1)?(crc>>>1)^40961:crc>>>1
 }
 return crc===0
}
const spec=[['Uint8',255],['Int8',127],['Uint8',255],['Int16',32767],['Uint16',65535],['Int32',2147483647],['Uint32',4294967295],null,['Float32',NaN],['Float64',NaN],['Uint8',0],['Uint16',0],['Uint32',0],['Uint8',255]]
const want={18:new Set([2,5,8,9,16,20,22,59,253]),20:new Set([0,1,2,3,5,6,73,78,253])}
export function parseFit(b,name='骑行'){
 const bad=msg=>{throw Error(msg)}
 if(b.length<14||String.fromCharCode(...b.subarray(8,12))!=='.FIT')bad('格式不符合 FIT 规范')
 const v=new DataView(b.buffer,b.byteOffset,b.byteLength)
 let i=b[0],end=i+v.getUint32(4,true),stamp=0
 if(i<12||end+2>b.length)bad('文件不完整')
 if(!check(b,end+2))bad('文件校验未通过')
 let defs=[],records=[],sessions=[]
 while(i<end){
  let head=b[i++],zip=head&128,id=zip?(head>>5)&3:head&15
  if(!zip&&(head&64)){
    i++;const le=b[i++]===0,type=v.getUint16(i,le);i+=2
    let fields=[],len=0,num=b[i++]
    for(let k=0;k<num;k++){
      const key=b[i++],size=b[i++],format=spec[b[i++]&31]
      if(format&&size&&want[type]?.has(key))fields.push([key,len,format])
      len+=size
    }
    if(head&32){const count=b[i++];for(let k=0;k<count;k++){len+=b[i+1];i+=3}}
    defs[id]={type,le,fields,len};continue
  }
  const def=defs[id];if(!def||i+def.len>end)bad('数据段不完整')
  let obj={}
  if(zip){stamp+=(head-(stamp&31))&31;obj[253]=stamp}
  for(let [key,off,[method,missing]] of def.fields){
    const val=v['get'+method](i+off,def.le)
    if(val!==missing&&Number.isFinite(val))obj[key]=val
  }
  i+=def.len
  if(obj[253]!=null)stamp=obj[253]
  if(def.type===18)sessions.push(obj)
  if(def.type===20&&obj[0]!=null&&obj[1]!=null&&(obj[0]||obj[1])&&Math.abs(obj[0])<=1014684820){
    const lon=obj[1]*180/2147483648,lat=obj[0]*180/2147483648
    records.push([lon,lat,obj[253],(obj[73]??obj[6])/1000,(obj[78]??obj[2])/5-500,obj[5]/100])
  }
 }
 if(!sessions.length)sessions.push({})
 const active=sessions.filter(s=>s[5]==null||s[5]===2||s[5]===21)
 if(!active.length)bad('非骑行活动')
 if(records.length<2)bad('没有可绘制的 GPS 轨迹')
 const rides=[]
 for(let s of active){
   const pts=sessions.length===1?records:records.filter(p=>p[2]>=(s[2]??0)&&p[2]<=(s[253]??Infinity))
   if(pts.length<2)continue
   const start=(s[2]??pts[0][2])
   if(!start)bad('缺少骑行时间戳')
   let prev,dist=0,move=0,up=0,alt=pts[0][4],segments=[],path=[],last
   for(let p of pts){
     if(prev){
       const dt=p[2]-prev[2],dx=(p[0]-prev[0])*Math.cos(p[1]*Math.PI/180)
       const delta=Math.hypot(dx,p[1]-prev[1])*111195
       if(delta>300||(dt>35&&delta>60)||(delta>90&&delta/Math.max(1,dt)>25)){
         if(path.length>1)segments.push(path);path=[];last=null
       }else{
         dist+=delta
         if(dt>0&&dt<=30&&(isFinite(p[3])?p[3]>=.5:delta/dt>=.75))move+=dt
       }
       if(Number.isFinite(p[4])&&(!isFinite(alt)||Math.abs(p[4]-alt)>=3)){
         if(isFinite(alt))up+=Math.max(0,p[4]-alt);alt=p[4]
       }
     }
     prev=p
     const pt=project(p[0],p[1])
     if(!last||Math.hypot(pt[0]-last[0],pt[1]-last[1])>.000022||p===pts.at(-1)){path.push(pt);last=pt}
   }
   if(path.length>1)segments.push(path)
   if(!segments.length)continue
   const km=s[9]>0?s[9]/1e5:dist/1000,seconds=s[59]/1000||move||s[8]/1000||0
   const mode=s[59]>0?'移动时间':move?'GPS 估算':'计时器'
   rides.push({id:[start,pts[0][0].toFixed(4),pts[0][1].toFixed(4),km.toFixed(2)].join('-'),name,start:(start+631065600)*1000,km,seconds,mode,up:s[22]??Math.round(up),segments,hr:s[16],power:s[20]})
 }
 if(!rides.length)bad('没有连续的 GPS 轨迹')
 return rides
}
export const maxImportBytes=256*1024*1024,maxRecordsInZip=2000
export function unpack(bytes,file){
 if(/\.zip$/i.test(file)){
   let size=0,cnt=0
   const obj=unzipSync(bytes,{filter:f=>{
     if(!/\.fit$/i.test(f.name)||/(^|\/)(__MACOSX|\.)/.test(f.name))return false
     size+=f.originalSize
     if(size>maxImportBytes||++cnt>maxRecordsInZip)throw Error('单个 ZIP 最多 2,000 条 FIT，解压后合计不超过 256 MB，请分批导入')
     return true
   }})
   if(!cnt)throw Error('压缩包内没有 FIT 文件')
   return Object.entries(obj)
 }
 return [[file,bytes]]
}
