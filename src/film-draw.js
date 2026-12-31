import {base,labelPoints,prepareFrame} from './carto.js'
import {projectScene,trace} from './replay.mjs'
const W=1080,H=1920,X=540,Y=880,rad=Math.PI/180
const unit=x=>Math.min(1,Math.max(0,x)),smooth=x=>unit(x)**2*(3-2*unit(x)),ease=x=>1-(1-unit(x))**4
const pad=n=>String(n).padStart(2,'0')
const fmt=n=>n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})
function day(d){const a=new Date(d);return [a.getFullYear(),pad(a.getMonth()+1),pad(a.getDate())]}
function hms(n){let s=Math.round(n);return [Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(pad).join(':')}
const zh='"PingFang SC","Microsoft YaHei",sans-serif',num='"DIN Condensed",Barlow,sans-serif',en='"Avenir Next",Barlow,sans-serif'
function label(c,str,x,y,size,col,opt={}){
 c.save();c.translate(x,y)
 if(opt.slant)c.transform(1,0,-opt.slant,1,0,0)
 c.font=(opt.weight||700)+' '+size+'px '+(opt.face||zh)
 if(opt.space)c.letterSpacing=opt.space+'px'
 c.textAlign=opt.align||'left';c.textBaseline='alphabetic'
 const w=Math.min(opt.max||1000,c.measureText(str).width)
 c.lineJoin='round';c.fillStyle=col
 if(opt.outline){c.lineWidth=opt.outline;c.strokeStyle=opt.edge||col;c.strokeText(str,0,0,opt.max||1000)}
 c.fillText(str,0,0,opt.max||1000);c.restore();return w
}
function line(c,x,y,a,b,co,w=2){
 c.beginPath();c.moveTo(x,y);c.lineTo(a,b);c.strokeStyle=co;c.lineWidth=w;c.stroke()
}
function dot(c,x,y,r,co,stroke=0){
 c.beginPath();c.arc(x,y,r,0,Math.PI*2)
 if(stroke){c.strokeStyle=co;c.lineWidth=stroke;c.stroke()}else{c.fillStyle=co;c.fill()}
}
function halo(c,x,y,r,co){
 const g=c.createRadialGradient(x,y,0,x,y,r)
 g.addColorStop(0,co+'ba');g.addColorStop(.4,co+'40');g.addColorStop(1,co+'00');dot(c,x,y,r,g)
}
function palette(theme,accent){
 return theme==='light'?{ink:'#f7f6f1',fg:'#151a1b',muted:'#555d5c',accent:accent.toLowerCase()==='#00ffc8'?'#00775d':accent}:
 {ink:theme==='dark'?'#0d0d0d':'#091816',fg:'#f6f6f4',muted:'#b4b5b4',accent}
}
function gradient(c,ink,stops){
 let g=c.createLinearGradient(0,0,0,H)
 for(let [pos,a] of stops)g.addColorStop(pos,ink+Math.round(255*a).toString(16).padStart(2,'0'))
 c.fillStyle=g;c.fillRect(0,0,W,H)
}
function brand(c,shot,plan,colors){
 const {ink,fg,muted,accent}=colors
 const [year,m,d]=day(plan.rides[0].start),[yr,mm,dd]=day(plan.rides.at(-1).start)
 c.save();c.translate(67,151);c.transform(1,0,-.51,1,0,0)
 c.fillStyle=accent
 for(let i=0;i<3;i++){c.globalAlpha=.62+i*.19;c.fillRect(i*17,-35,12,35)}
 c.restore()
 label(c,year,153,153,47,fg,{face:num,space:2,max:96});line(c,255,117,255,153,muted+'80')
 label(c,'公路骑行手记',285,149,32,fg,{space:3})
 if(shot.kind==='chapter'){
  label(c,pad(shot.index+1),902,160,68,accent,{face:num,align:'right',slant:.11})
  line(c,922,156,938,118,accent,3.4)
  label(c,pad(plan.count),1008,155,51,fg,{face:num,align:'right',slant:.11})
 }else{
  let range=year===yr?m+'.'+d+'  —  '+mm+'.'+dd:year+'.'+m+'  —  '+yr+'.'+mm
  label(c,range,1008,150,28,fg,{face:'Menlo,monospace',align:'right',max:448})
 }
 label(c,'OpenFreeMap   © OpenMapTiles   ·   © OpenStreetMap contributors',540,1830,21,muted,{face:en,align:'center',max:965,weight:500})
}
function stat(c,x,y,title,value,unit,colors,max=245){
 label(c,title,x,y,31,colors.muted,{weight:500,space:2})
 const w=label(c,value,x-2,y+92,86,colors.fg,{face:num,max,space:.7})
 if(unit)label(c,unit,x+w+10,y+89,30,colors.accent,{face:unit==='次'?zh:en})
}
function details(c,shot,plan,col,u){
 const {accent,fg,muted}=col,group=shot.kind==='chapter'
 const {km,moving,speed}=shot.stats
 const velocity=speed?speed.toFixed(1):'—'
 brand(c,shot,plan,col)
 if(group){
  const rise=ease(u*9)
  c.save();c.translate(-38*(1-rise),0);c.globalAlpha=.65+.35*rise
  const w=label(c,shot.city||'骑行记录',69,266,35,accent,{max:635,space:2})
  line(c,100+w,237,100+w,268,muted)
  label(c,shot.rides.length+' 次骑行',125+w,266,34,fg,{space:1.5,max:243})
  label(c,shot.title,60,408,124,fg,{weight:900,slant:.145,outline:2.2,space:2,max:825})
  c.restore()
  const step=940/plan.count
  for(let n=0;n<plan.count;n++){
   const x=68+step*n
   c.fillStyle=muted+'50';c.fillRect(x,1728,step-9,6)
   if(n>shot.index)continue
   c.fillStyle=n===shot.index?accent:accent+'ae';c.fillRect(x,1728,(step-9)*(n===shot.index?u:1),6)
  }
  if(shot.index===plan.count-1&&shot.rides.length>1){
   label(c,'最长单次',757,1429,27,muted,{space:2})
   label(c,fmt(Math.max(...shot.rides.map(r=>r.km)))+' km',757,1493,38,accent,{face:en,max:243})
  }
  stat(c,68,1583,'骑行时间',hms(moving),'',col,427)
  stat(c,553,1583,'均速',velocity,'km/h',col)
 }else{
  const annual=day(shot.rides[0].start)[0]===day(shot.rides.at(-1).start)[0]&&shot.rides.length>1
  label(c,shot.rides.length===1?'单次骑行记录':shot.countries.length>1&&annual?'这一年，骑过的国家与城市':shot.places.length>=2&&annual?'这一年，骑过的城市':'我的骑行足迹',68,255,34,accent,{space:2})
  const pair=shot.title.split(' / ')
  if(pair.length===2&&pair.every(s=>s.length<=3)){
   const w=label(c,pair[0],58,401,130,fg,{outline:2,weight:900,slant:.145,space:3,max:393})
   line(c,100+w,401,144+w,295,accent,8)
   label(c,pair[1],183+w,401,130,fg,{outline:2,weight:900,slant:.145,space:3,max:394})
  }else label(c,shot.title,58,401,130,fg,{outline:2,weight:900,slant:.145,max:934})
  const world=shot.countries.length>1,many=shot.places.length>2,list=world?shot.countries:many?shot.places:shot.extra
  if(list.length){
   label(c,world?'骑行版图':many?'骑过的城市':'途经县级市',69,493,32,muted,{space:2})
   const visible=list.slice(0,5).join(' · ')+(list.length>5?' 等':'')
   label(c,visible,286,493,36,fg,{max:706})
  }
  stat(c,68,1594,'骑行次数',shot.rides.length,'次',col,186)
  stat(c,327,1594,'骑行时间',hms(moving),'',col,379)
  stat(c,732,1594,'均速',velocity,'km/h',col,174)
  line(c,69,1749,1009,1749,muted+'80',1.6)
 }
 label(c,group?'本组里程':'累计里程',68,group?1364:1347,group?31:33,group?muted:accent,{space:3})
 const w=label(c,fmt(km),56,1516,group?174:192,fg,{face:num,weight:700,slant:.1,space:1.4,max:group?566:765})
 label(c,'km',w+84,1515,48,accent,{face:en,slant:.1})
}
export function measure(shot){
 const a=shot.tilt*rad,ca=Math.cos(a),sa=Math.sin(a)
 let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity
 for(const ride of shot.rides)for(const seg of ride.lines)for(const [x,y] of seg){
  const u=ca*x-sa*y,v=sa*x+ca*y
  l=Math.min(l,u);r=Math.max(r,u);t=Math.min(t,v);b=Math.max(b,v)
 }
 const u=(l+r)/2,v=(t+b)/2,g=shot.kind==='chapter'
 return {x:ca*u+sa*v,y:-sa*u+ca*v,k:Math.min(35000,(g?783:853)/Math.max(.001,r-l),(g?720:694)/Math.max(.001,b-t))}
}
function camera(shot,u){
 if(shot.kind==='opening'){
  const t=unit(u/.887),f=(1-t)**3*(1+3*t),z=4.9**f
  return [z,3*f,shot.rides.length>1?235*f:0,-68*f]
 }
 if(shot.kind==='closing')return [1.135-.157*ease(u),-2.3*(1-ease(u)),0,0]
 const wave=Math.sin(Math.PI*u),a=[5,-7,7,-6,5,-8][shot.index]
 return [1+.19*wave**2+.24*(1-smooth(u/.27)),shot.tilt+a*wave**2,25*Math.sin(2*Math.PI*u)*(1-u),-16*Math.sin(2*Math.PI*u)*(1-u)]
}
export function cameraBounds(shot){
 let w=0,h=0
 const frames=shot.end-shot.start
 for(let i=0;i<frames;i++){
  const [z,angle,x,y]=camera(shot,i/(frames-1))
  const co=Math.abs(Math.cos(angle*rad)),si=Math.abs(Math.sin(angle*rad))
  w=Math.max(w,2*((X*co+630*si)/z+Math.abs(x)))
  h=Math.max(h,2*((630*co+X*si)/z+Math.abs(y)))
 }
 return [Math.ceil(w)+2,Math.ceil(h)+2]
}
function chapterLabels(c,scene,cam){
 const [z,angle,px,py]=cam,ca=Math.cos(angle*rad),sa=Math.sin(angle*rad)
 const used=[],shown=new Set(),{fg,ink}=scene.colors
 c.save()
 for(const pt of scene.names){
  const x=X+z*((pt.x-px)*ca-(pt.y-py)*sa)
  const y=Y+z*((pt.y-py)*ca+(pt.x-px)*sa)
  const size=pt.rank===0?34:pt.rank===1?30:25,half=size*pt.name.length/2
  const opacity=smooth((Math.min(x,W-x)-half-22)/66)*smooth((Math.min(y-462,1315-y))/82)
  if(opacity<=.02||shown.has(pt.name)||used.some(p=>Math.abs(x-p.x)<half+p.half+41&&Math.abs(y-p.y)<68))continue
  used.push({x,y,half});shown.add(pt.name)
  c.globalAlpha=opacity*(pt.rank===0?.9:pt.rank===1?.72:.56)
  label(c,pt.name,x,y+size/3,size,fg,{align:'center',outline:5,edge:ink,weight:pt.rank===0?650:500})
 }
 c.restore()
}
function captionPins(c,scene,shot,col,cam){
 const [z,degrees,panX,panY]=cam,co=Math.cos(degrees*rad),si=Math.sin(degrees*rad)
 const used=[]
 for(const [i,p] of shot.pins.entries()){
  const a=(p.pt[0]-scene.x)*scene.k-panX,b=(p.pt[1]-scene.y)*scene.k-panY
  const x=X+z*(a*co-b*si),y=Y+z*(a*si+b*co)
  if(x<43||x>1037||y<540||y>1260)continue
  let dx=x<190?100:x>890?-100:p.dx,s=Math.sign(dx),tx=Math.max(172,Math.min(908,x+dx)),ty=Math.max(560,Math.min(1250,y+p.dy))
  for(const [u,v] of used)if(Math.abs(tx+58*s-u)<140&&Math.abs(ty-v)<60)ty+=ty>Y?-75:75
  used.push([tx+58*s,ty])
  line(c,x,y,tx,ty,col.ink,5);line(c,x,y,tx,ty,col.fg,1.75);line(c,tx,ty,tx+s*15,ty,col.fg,1.75)
  halo(c,x,y,29,col.accent);dot(c,x,y,15,col.accent,2);dot(c,x,y,9,col.ink);dot(c,x,y,5.5,col.fg)
  label(c,p.n,tx+s*20,ty+14,i<2?44:36,i<2?col.fg:col.accent,{align:s>0?'left':'right',outline:8,edge:col.ink,max:122})
 }
}
function trails(c,scene,shot,u,z,options,accent){
 const g=shot.kind==='chapter',n=shot.rides.length,weight=(g?n>10?4.9:6.45:3.65)/z
 const road=new Path2D(),hot=new Path2D(),heads=[]
 const stroke=(p,m,a,col=accent)=>{c.strokeStyle=col;c.lineWidth=m*weight;c.globalAlpha=a;c.stroke(p)}
 c.save();c.lineCap='round';c.lineJoin='round'
 if(shot.kind==='opening')road.addPath(scene.outline)
 else{
  stroke(scene.outline,.83,.31)
  for(const [j,route] of scene.routes.entries()){
   const f=g?(u+.044)/(.51+.255*Math.sqrt(route.span)+.075*((j*.618+.33*shot.index)%1)):(u+.03)/(.2+.065*(j*.618%1))
   if(f>=1){road.addPath(route.path);continue}
   const r=1-(1-unit(f))**(g?1.25:1.55)
   let front=j<9&&g?new Path2D():null
   const p=trace(route.parts,r*route.length,road,front,Math.min(85,route.length*.055))
   if(front&&p&&!heads.some(([x,y])=>Math.hypot(p[0]-x,p[1]-y)*z<46)){
    hot.addPath(front);heads.push([p[0],p[1],1-smooth((f-.86)/.14)])
   }
  }
 }
 if(options.glow){stroke(road,4.7,.037);stroke(road,2.9,.099);stroke(road,1.71,.19)}
 stroke(road,1.06,1);stroke(road,.4,.28,'#cafff1');stroke(hot,.78,.93,'#ffffff')
 for(const [x,y,opacity] of heads){
  const s=(heads.length>3?.81:.98)/z
  c.globalAlpha=opacity
  if(options.glow)halo(c,x,y,55*s,accent)
  dot(c,x,y,14*s,accent);dot(c,x,y,9*s,'#f8fff9');dot(c,x,y,4*s,accent)
 }
 c.restore()
}
export async function prepareShot(shot,options,signal){
 const g=shot.kind==='chapter',v=measure(shot)
 const bw=1740,bh=1700
 // Include everything visible between the opaque header/footer at every
 // camera angle. The outer parts of the rotation buffer never reach the frame.
 const [w,h]=cameraBounds(shot)
 await prepareFrame(v,w,h,options.online,signal,undefined,true)
 signal.throwIfAborted()
 const bg=document.createElement('canvas')
 const ratio=shot.kind==='opening'?1.65:1
 bg.width=bw*ratio;bg.height=bh*ratio
 const c=bg.getContext('2d',{alpha:false});c.scale(ratio,ratio)
 base(c,v,bw,bh,options.theme)
 const names=g&&options.labels?labelPoints(v).filter(p=>p.rank<3&&p.name.length<=8&&Math.abs(p.x-v.x)*v.k<825&&Math.abs(p.y-v.y)*v.k<800).map(p=>({...p,x:(p.x-v.x)*v.k,y:(p.y-v.y)*v.k})):[]
 const routeScene=projectScene(shot.rides,v,bw,bh)
 for(const route of routeScene.routes){
  route.path=new Path2D()
  for(const pts of route.parts){
   route.path.moveTo(pts[0][0],pts[0][1])
   for(let j=1;j<pts.length;j++)route.path.lineTo(pts[j][0],pts[j][1])
  }
 }
 return {...v,...routeScene,bg,bw,bh,names,colors:palette(options.theme,options.color)}
}
export function drawFilmFrame(c,shot,plan,u,scene,options){
 const cam=camera(shot,u),[z,angle,px,py]=cam,{colors:col,bg,bw,bh}=scene
 const g=shot.kind==='chapter'
 c.save();c.scale(c.canvas.width/W,c.canvas.height/H)
 c.fillStyle=col.ink;c.fillRect(0,0,W,H)
 c.save();c.translate(X,Y);c.rotate(angle*rad);c.scale(z,z);c.translate(-bw/2-px,-bh/2-py)
 c.drawImage(bg,0,0,bw,bh)
 c.restore()
 if(g)chapterLabels(c,scene,cam)
 c.save();c.translate(X,Y);c.rotate(angle*rad);c.scale(z,z);c.translate(-bw/2-px,-bh/2-py)
 trails(c,scene,shot,u,z,options,col.accent)
 c.restore()
 gradient(c,col.ink,g?[[0,1],[.09,.97],[.15,.91],[.24,.23],[.32,.01],[.63,.03],[.72,.8],[.79,1],[1,1]]:[[0,1],[.15,1],[.261,.96],[.32,.09],[.55,.02],[.65,.65],[.697,.98],[.748,1],[1,1]])
 if(!g&&options.labels)captionPins(c,scene,shot,col,cam)
 if(g){
  c.save();c.translate(961,329);c.rotate(angle*rad)
  label(c,'N',0,-46,23,col.fg,{face:en,align:'center'})
  c.beginPath();c.moveTo(0,-30);c.lineTo(14,14);c.lineTo(0,4);c.lineTo(-14,14);c.closePath();c.fillStyle=col.fg;c.fill();c.restore()
 }
 details(c,shot,plan,col,u)
 if(shot.kind==='closing'&&u>.93){c.fillStyle='#000';c.globalAlpha=smooth((u-.93)/.07);c.fillRect(0,0,W,H)}
 c.restore()
}
