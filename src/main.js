import boundaries from './areas.bin'
import world from './world.bin'
import journeys from './journeys.bin'
import {gunzipSync} from 'fflate'
import {setAreas,classify} from './regions.mjs'
import {planFilm,rideType} from './film-plan.mjs'
import {createFilm} from './film-encode.js'
import {prefersOnline,rememberOnline} from './preferences.mjs'

import {Map as MapIcon,ChartNoAxesCombined,CircleHelp,FilePlus2,Download,SlidersHorizontal,ArrowDownWideNarrow,ShieldCheck,Trash2,Layers,ChevronDown,Maximize,Plus,Minus,Scan,Play,Pause,Timer,Gauge,Mountain,Settings2,Minimize,Check,X,CloudUpload,CalendarDays,ArrowUpDown,FileDown,Route,TrendingUp,FolderOpen} from 'lucide'
import {unproject,parseFit,unpack,maxImportBytes} from './fit.mjs'
import {loadRegion,viewFor,posterLayout,prepareFrame,prepare,base,mapLabels,lines,local,near,loadOnline,onmap} from './carto.js'
import sample from './demo.json'
setAreas(boundaries,world)
const icons={Map:MapIcon,ChartNoAxesCombined,CircleHelp,FilePlus2,Download,SlidersHorizontal,ArrowDownWideNarrow,ShieldCheck,Trash2,Layers,ChevronDown,Maximize,Plus,Minus,Scan,Play,Pause,Timer,Gauge,Mountain,Settings2,Minimize,Check,X,CloudUpload,CalendarDays,ArrowUpDown,FileDown,Route,TrendingUp,FolderOpen}
const icon=(n,size=18)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[n].map(([tag,a])=>'<'+tag+' '+Object.entries(a).map(([k,v])=>k+'="'+v+'"').join(' ')+'/>').join('')}</svg>`
const $=id=>document.getElementById(id), esc=s=>String(s).replace(/[&<>"']/g,ch=>'&#'+ch.charCodeAt(0)+';')
document.querySelectorAll('[data-i]').forEach(el=>el.outerHTML=icon(el.dataset.i,el.dataset.i==='ChevronDown'?15:18))
const cv=$('canvas'),ctx=cv.getContext('2d'),ground=document.createElement('canvas'),dialog=$('dialog'),menu=$('menu')
const pad=n=>String(n).padStart(2,'0'),fmt=(x,d=2)=>Number(x).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d}),date=(s,sep='.')=>{let t=new Date(s);return [t.getFullYear(),pad(t.getMonth()+1),pad(t.getDate())].join(sep)}
function hms(t){t=Math.round(t);return pad(Math.floor(t/3600))+':'+pad(Math.floor(t/60)%60)+':'+pad(t%60)}
function totals(a){let km=0,sec=0,up=0;for(let r of a){km+=r.km;sec+=r.seconds;up+=r.up}return {km,sec,up,avg:sec>0&&a.every(r=>r.seconds>0)?km*3600/sec:0}}
let demo=true,all=[],chosen=new Set(),visible=[],sel=[],focus=null,theme='dark',color='#00ffc8',glow=true,labels=true,online=prefersOnline(),sort='new',from='',to='',keyword='',analysis=false,token,menuOwner,busy=false
let width=1,height=1,ratio=1,view={x:3426,y:1674,k:58},dirty=true,drawReq=0,fitPending=true,mapReady=false
const actives=()=>focus?[focus]:sel
const swatches=['#00ffc8','#d5ff37','#ff6237','#ffc95e','#ff638c','#68b9ff']
function msg(text,delay=3300){clearTimeout(token);$('toast').textContent=text;$('toast').hidden=false;if(delay)token=setTimeout(()=>$('toast').hidden=true,delay)}
function modal(title,html,wide=false){
 menu.hidden=true;dialog.className=wide?'wide':''
 dialog.innerHTML=`<div class="between modhead"><h2>${title}</h2><button id="close" aria-label="关闭">${icon('X',22)}</button></div><div class="content">${html}</div>`
 $('close').onclick=()=>dialog.close()
 if(!dialog.open)dialog.showModal()
}
dialog.addEventListener('click',e=>{if(e.target===dialog){let r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()}})
function pop(el,html){
 if(!menu.hidden&&menuOwner===el){menu.hidden=true;return false}
 menuOwner=el;menu.innerHTML=html;menu.hidden=false
 const r=el.getBoundingClientRect(),w=menu.offsetWidth
 menu.style.left=Math.max(12,Math.min(innerWidth-w-12,el===$('layers')?r.left:r.right-w))+'px'
 menu.style.top=Math.max(8,Math.min(innerHeight-menu.offsetHeight-12,r.bottom+8))+'px';return true
}
document.addEventListener('pointerdown',e=>{if(!menu.contains(e.target)&&!menuOwner?.contains(e.target))menu.hidden=true})
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!dialog.open){if(!menu.hidden)menu.hidden=true;else if(document.body.classList.contains('expanded'))toggleFull();else if(focus)reset()}})
let sampleKey='europe',scope='all'
const europeanRides=JSON.parse(new TextDecoder().decode(gunzipSync(journeys)))
const demos={europe:'欧洲五国',shanghai:'上海与苏州'}
const types={all:'全部',local:'同城',cross:'跨城',international:'跨国',unknown:'其他'}
function sampleData(key=sampleKey){
 sampleKey=key;demo=true
 const data=structuredClone(key==='europe'?europeanRides:sample)
 all=data.map(prepare);chosen=new Set(all)
 $('example').innerHTML=demos[key]+' · 示例'+icon('ChevronDown',13)
 resetFilter();redraw();$('records').scrollTop=0
}
function typeTabs(rows){
 const counts={all:rows.length}
 for(const r of rows){
  const t=rideType(r);counts[t]=(counts[t]||0)+1
 }
 if(!counts[scope])scope='all'
 const bar=$('tripTypes'),keys=Object.keys(types).filter(k=>counts[k])
 bar.hidden=keys.length<=2
 bar.innerHTML=bar.hidden?'':keys.map(k=>`<button data-type="${k}" aria-pressed="${scope===k}">${types[k]}<span>${counts[k]}</span></button>`).join('')
 for(const btn of bar.querySelectorAll('button'))btn.onclick=()=>{
  scope=btn.dataset.type;redraw();$('records').scrollTop=0
 }
 return scope==='all'?rows:rows.filter(r=>rideType(r)===scope)
}
function resetFilter(){scope='all';from=to=keyword='';sort='new'}
const matches=r=>(!from||date(r.start,'-')>=from)&&(!to||date(r.start,'-')<=to)&&(!keyword||(r.title+r.name+classify(r).countries.join('')+classify(r).cities.map(c=>c.name).join('')).toLowerCase().includes(keyword.toLowerCase()))
function redraw(){
 forgetMovie()
 visible=typeTabs(all.filter(matches)).sort(({new:(a,b)=>b.start-a.start,old:(a,b)=>a.start-b.start,long:(a,b)=>b.km-a.km,speed:(a,b)=>b.km/(b.seconds||Infinity)-a.km/(a.seconds||Infinity)})[sort])
 sel=visible.filter(r=>chosen.has(r)).sort((a,b)=>a.start-b.start)
 $('filterBtn').classList.toggle('on',!!(from||to||keyword||scope!=='all'))
 $('count').textContent=visible.length
 $('example').hidden=!demo;$('manage').hidden=demo||!all.length
 $('manage').firstChild.textContent='管理'
 $('all').checked=!!visible.length&&sel.length===visible.length;$('all').indeterminate=!!sel.length&&sel.length<visible.length
 $('all').disabled=!visible.length
 $('selected').textContent='已选 '+sel.length+' 条'
 for(let id of ['export','play'])$(id).disabled=!sel.length
 let {km,sec,avg,up}=totals(sel)
 $('range').textContent=sel.length?date(sel[0].start)+'  —  '+date(sel.at(-1).start):'未选择骑行记录'
 $('distance').textContent=fmt(km)
 $('stats').innerHTML=[['Timer','骑行时间',hms(sec),''],['Gauge','均速',avg?fmt(avg,1):'—','km/h'],['Mountain','累计爬升',fmt(up,0),'m']].map(([i,k,v,u])=>`<div><label>${icon(i,14)}${k}</label><span>${v}<em>${u}</em></span></div>`).join('')
 let max=Math.max(...sel.map(r=>r.km),1),d=sel.map((r,i)=>`${i?'L':'M'}${1+124*i/(sel.length-1)} ${49-r.km/max*44}`).join('')
 $('trend').innerHTML=sel.length>1?`<svg viewBox="0 0 130 56" role="img" aria-label="按日期排列的单次里程"><defs><linearGradient id="a" x1="0" x2="0" y1="0" y2="1"><stop stop-color="var(--accent)" stop-opacity=".28"/><stop offset="1" stop-color="var(--accent)" stop-opacity="0"/></linearGradient></defs><path d="${d} L125 56 L1 56Z" fill="url(#a)"/><path d="${d}" fill="none" stroke="var(--accent)" stroke-linejoin="round" stroke-width="1.7"/><circle cx="125" cy="${49-sel.at(-1).km/max*44}" r="3" fill="var(--accent)"/></svg>`:''
 const list=$('records');let old=list.scrollTop
 list.innerHTML=visible.map((r,i)=>`<div class="ride ${chosen.has(r)?'':'off'}" data-id="${i}"><input type="checkbox" aria-label="显示${esc(r.title)}" ${chosen.has(r)?'checked':''}><button title="定位并查看 ${esc(r.title)}"><canvas width="116" height="98"></canvas><span class="desc"><b>${esc(r.title)}</b><small>${date(r.start)}${rideType(r)==='international'?'<em class="routeTag">跨国</em>':rideType(r)==='cross'?'<em class="routeTag nearby">跨城</em>':''}</small></span><strong>${fmt(r.km)}<em>km</em></strong></button></div>`).join('')
 list.scrollTop=old
 if(!visible.length){
  list.innerHTML=`<div class="empty">${icon('Route',32)}<p>${all.length?'当前筛选没有匹配的记录':'尚未导入骑行记录'}</p><button id="noData" class="accent">${all.length?'清除筛选':'查看示例'}</button></div>`
  $('noData').onclick=()=>{if(!all.length)sampleData();else{resetFilter();redraw()}}
 }
 list.querySelectorAll('.ride').forEach((row,i)=>{
  let r=visible[i];const box=row.querySelector('input')
  box.onchange=()=>{if(box.checked)chosen.add(r);else chosen.delete(r);redraw()}
  row.querySelector('button').onclick=()=>{
   if(!chosen.has(r)){chosen.add(r);redraw()}
   if(analysis)setTab(false)
   if(focus===r){reset();return}
   focus=r;list.querySelectorAll('.ride').forEach((item,k)=>item.classList.toggle('focus',i===k));fitView();statusHint()
   if(innerWidth<761)window.scrollTo({top:0,behavior:'smooth'})
  }
 })
 thumbs();reset();if(analysis)drawAnalysis()
}
let thumbnailObserver
function thumbs(){
 thumbnailObserver?.disconnect()
 const canvases=$('records').querySelectorAll('canvas')
 function paint(t){
   const r=visible[Number(t.closest('.ride').dataset.id)],c=t.getContext('2d'),v=viewFor([r],116,98,.13,.15);c.clearRect(0,0,116,98)
   c.strokeStyle='#ffffff09';c.lineWidth=1
   for(let n=0;n<7;n++){c.beginPath();c.moveTo(n*20+4,0);c.lineTo(n*20+4,98);c.moveTo(0,n*20+6);c.lineTo(116,n*20+6);c.stroke()}
   lines(c,v,116,98,[r],color,false,1,1,r)
 }
 if(canvases.length<50||!window.IntersectionObserver)return canvases.forEach(paint)
 thumbnailObserver=new IntersectionObserver((entries,observer)=>{
  if(observer!==thumbnailObserver)return
  for(const entry of entries)if(entry.isIntersecting&&entry.target.isConnected){
   paint(entry.target);observer.unobserve(entry.target)
  }
 },{rootMargin:'320px'})
 canvases.forEach(t=>thumbnailObserver.observe(t))
}
$('all').onchange=e=>{for(let r of visible){if(e.target.checked)chosen.add(r);else chosen.delete(r)}redraw()}
function reset(){focus=null;document.querySelector('.ride.focus')?.classList.remove('focus');fitView();statusHint()}
function statusHint(){
 let h=$('hint');h.hidden=true;$('showAll').hidden=!focus
 if(!sel.length){h.textContent=all.length?'勾选记录，在地图上叠加路线':'导入 FIT 或 ZIP 文件以绘制轨迹';h.hidden=false;return}
 let uncovered=actives().some(r=>!local(r.box)||!local(r.box.slice(2)))
 if(!online&&uncovered){h.innerHTML='超出离线底图范围，轨迹仍可查看。 <button id="enable">加载在线底图</button>';h.hidden=false;$('enable').onclick=()=>setOnline(true)}
 else if(focus){
  h.innerHTML=`<b>${esc(focus.title)}</b>　${fmt(focus.km)} km · ${hms(focus.seconds)} · ${focus.seconds?fmt(focus.km*3600/focus.seconds,1):'—'} km/h　<button id="detail">详情</button>`;h.hidden=false
  $('detail').onclick=()=>detail(focus)
 }
}
function fitView(){if(!width||width===1||analysis){fitPending=true;return}
 let r=actives();view=viewFor(r.length?r:visible,width,height,width<500?.115:.118,Math.min(.34,Math.max(114/height,.155)))
 view.y+=Math.min(16,height*.022)/view.k;fitPending=false;invalidate()
}
let onlineTimer,activeTiles,wasOffline=false
function invalidate(){
 dirty=true;paintSoon();clearTimeout(onlineTimer)
 if(!online||!(width>1&&height>1))return
 onlineTimer=setTimeout(async()=>{
  activeTiles?.abort()
  const controller=activeTiles=new AbortController(),current=view
  try{
   await loadOnline(current,width,height,controller.signal)
   if(!controller.signal.aborted&&online&&current===view){dirty=true;wasOffline=false;paintSoon()}
  }catch{
   if(controller.signal.aborted||!online||current!==view)return
   if(!wasOffline)msg('在线地图暂时不可用，已保留离线底图和骑行轨迹')
   wasOffline=true
  }
 },250)
}
onmap(()=>{dirty=true;paintSoon()})
function paintSoon(){if(!drawReq)drawReq=requestAnimationFrame(draw)}
function draw(){
 drawReq=0;if(!width||analysis)return
 if(dirty){
  const g=ground.getContext('2d');g.setTransform(ratio,0,0,ratio,0,0)
  base(g,view,width,height,theme,false);dirty=false
  let km=Math.cos(unproject([view.x,view.y])[1]*Math.PI/180)*40075/4096/view.k
  let len=km*88,m=10**Math.floor(Math.log10(len)),n=[5,2,1].find(i=>i*m<=len)*m
  $('scale').textContent=n>=1?Math.round(n)+' km':Math.round(n*1000)+' m';$('scalebar').style.width=n/km+'px'
 }
 ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(ground,0,0)
 ctx.setTransform(ratio,0,0,ratio,0,0)
 lines(ctx,view,width,height,actives(),color,glow)
 if(labels)mapLabels(ctx,view,width,height,theme)
}
function resize(){
 if(!cv.clientWidth||!cv.clientHeight)return
 width=cv.clientWidth;height=cv.clientHeight;ratio=Math.min(2,Math.max(devicePixelRatio,1.4))
 ground.width=cv.width=Math.round(width*ratio);ground.height=cv.height=Math.round(height*ratio)
 fitView()
}
new ResizeObserver(resize).observe(cv)
function zoom(m,x=width/2,y=height/2){
 let k=Math.min(30000,Math.max(.1,view.k*m))
 view.x+=(x-width/2)*(1/view.k-1/k);view.y+=(y-height/2)*(1/view.k-1/k);view.k=k;invalidate()
}
cv.onwheel=e=>{e.preventDefault();zoom(Math.exp(-Math.max(-300,Math.min(300,e.deltaY))*.0025),e.offsetX,e.offsetY)}
cv.ondblclick=e=>zoom(1.65,e.offsetX,e.offsetY)
let pointers=new Map()
function pair(){let pts=[...pointers.values()];if(!pts.length)return [0,0,0];let [a,b]=[pts[0],pts.at(-1)];return [(a[0]+b[0])/2,(a[1]+b[1])/2,Math.hypot(a[0]-b[0],a[1]-b[1])]}
cv.onpointerdown=e=>{cv.setPointerCapture(e.pointerId);pointers.set(e.pointerId,[e.clientX,e.clientY])}
cv.onpointermove=e=>{
 if(!pointers.has(e.pointerId))return
 let [x,y,l]=pair();pointers.set(e.pointerId,[e.clientX,e.clientY])
 let [a,b,m]=pair(),rect=cv.getBoundingClientRect()
 view.x-=(a-x)/view.k;view.y-=(b-y)/view.k
 if(l&&m)zoom(m/l,a-rect.left,b-rect.top);else invalidate()
}
cv.onlostpointercapture=cv.onpointercancel=cv.onpointerup=e=>pointers.delete(e.pointerId)
cv.onkeydown=e=>{
 if(e.key==='+'||e.key==='=')zoom(1.4)
 if(e.key==='-')zoom(1/1.4)
 if(e.key.startsWith('Arrow')){
  e.preventDefault();view.x+=((e.key==='ArrowRight')-(e.key==='ArrowLeft'))*60/view.k;view.y+=((e.key==='ArrowDown')-(e.key==='ArrowUp'))*60/view.k;invalidate()
 }
}
function toggleFull(){const on=document.body.classList.toggle('expanded');$('full').innerHTML=icon(on?'Minimize':'Maximize');$('full').title=on?'退出全屏':'放大地图'}
$('full').onclick=toggleFull;$('in').onclick=()=>zoom(1.5);$('out').onclick=()=>zoom(1/1.5);$('fit').onclick=fitView;$('showAll').onclick=reset
$('sort').onclick=()=>{
 const opts={new:'日期从新到旧',old:'日期从旧到新',long:'里程从长到短',speed:'均速从高到低'}
 if(pop($('sort'),Object.entries(opts).map(([k,l])=>`<button data-opt="${k}">${l}${sort===k?icon('Check',16):''}</button>`).join('')))menu.querySelectorAll('button').forEach(b=>b.onclick=()=>{sort=b.dataset.opt;menu.hidden=true;redraw()})
}
$('filterBtn').onclick=()=>{
 if(!pop($('filterBtn'),`<form id="criteria"><b>筛选骑行记录</b><label>国家、城市、路线或文件名<input id="search" value="${esc(keyword)}" placeholder="搜索骑行记录"></label><label>起始日期<input type="date" value="${from}" id="from"></label><label>结束日期<input type="date" value="${to}" id="to"></label><div class="between"><button type="button" id="resetFilter">重置</button><button class="button primary">应用筛选</button></div></form>`))return
 $('criteria').onsubmit=e=>{e.preventDefault();if($('from').value&&$('to').value&&$('from').value>$('to').value)return msg('起始日期不能晚于结束日期');from=$('from').value;to=$('to').value;keyword=$('search').value.trim();menu.hidden=true;redraw()}
 $('resetFilter').onclick=()=>{resetFilter();menu.hidden=true;redraw()}
}
function setOnline(enabled){
 online=enabled
 activeTiles?.abort()
 clearTimeout(onlineTimer)
 if(!online)view.online=null
 if(!rememberOnline(enabled))msg('浏览器未允许保存偏好，此次设置仅在本页生效')
 wasOffline=false
 invalidate();statusHint()
}
window.addEventListener('online',()=>{if(online)invalidate()})
function layerMenu(){
 if(!pop($('layers'),`<section class="opts"><b>底图</b><div class="tabs">${['碳黑','墨绿','浅灰'].map((n,i)=>`<button data-theme="${['dark','night','light'][i]}" class="${theme===['dark','night','light'][i]?'current':''}">${n}</button>`).join('')}</div><b>轨迹颜色</b><div class="between swatches">${swatches.map(a=>`<button aria-label="轨迹颜色 ${a}" style="background:${a}" data-color="${a}">${color===a?icon('Check',16):''}</button>`).join('')}<input type="color" id="custom" title="自定义轨迹颜色" value="${color}"></div>
 ${[['标注地名','labels',labels],['轨迹发光','glow',glow],['在线底图','online',online]].map(([s,id,val])=>`<label class="between">${s}<input type="checkbox" id="${id}" ${val?'checked':''}></label>`).join('')}</section>`))return
 function refresh(){menu.hidden=true;layerMenu();invalidate();thumbs()}
 menu.querySelectorAll('[data-theme]').forEach(b=>b.onclick=()=>{theme=b.dataset.theme;if(theme==='light'&&color===swatches[0])color='#00896a';if(theme!=='light'&&color==='#00896a')color=swatches[0];document.body.classList.toggle('light',theme==='light');refresh()})
 menu.querySelectorAll('[data-color]').forEach(b=>b.onclick=()=>{color=b.dataset.color;refresh()})
 $('custom').onchange=e=>{color=e.target.value;refresh()}
 $('glow').onchange=e=>{glow=e.target.checked;paintSoon()};$('labels').onchange=e=>{labels=e.target.checked;paintSoon()}
 $('online').onchange=e=>setOnline(e.target.checked)
}
$('layers').onclick=layerMenu
$('help').onclick=()=>modal('如何制作骑行地图',`<div class="guide"><h3>导入骑行</h3><p>选择或拖入一个或多个 FIT 文件，也可以导入含 FIT 文件的 ZIP。单个 ZIP 最多 2,000 条，解压后合计不超过 256 MB。首次成功导入会替换示例。后续导入自动合并、去重。</p><h3>整理轨迹</h3><p>勾选要显示的记录，或按日期和路线名称筛选。点击一条记录可定位该次骑行，点击「查看全部」恢复总览。用滚轮或两指缩放，拖动地图平移。</p><h3>城市与片区</h3><p>按轨迹判断途经的国家与城市。跨国骑行独立归组，同一国家内跨越不同城市的记录计为跨城。每条记录仅统计一次。可在骑行列表中按类型切换，也可搜索地名。一个城市超过 40 次骑行时，可按主要骑行区县细分。少量记录会合到邻近片区。每部视频最多 6 组，具体分组见数据分析。国内按 DataV.GeoAtlas 区县估算，境外用 Natural Earth 简化边界和邻近城市估算。短暂越界可能被忽略，不能用于导航。</p><h3>竖屏成片</h3><p>选好记录后点「预览成片」，浏览器会在本机生成带配乐的竖屏视频。点分组可跳转到相应画面。「下载 MP4」保存正在预览的文件。单独查看某次骑行时只生成该次的视频。</p><h3>数据口径</h3><p>均速按总里程除以总移动时间计算。若缺少移动时间，会用 GPS 估算，必要时使用计时器时间。数据分析可查看每次活动的计算依据。地名和片区根据 GPS 轨迹估算，可在详情中修改记录名称。日期采用当前设备时区。</p><h3>本机处理</h3><p>骑行文件和导入数据只保存在当前页面内存中，刷新会清空。导出图片前请留意是否包含住址等私密位置。</p><h3>在线底图</h3><p>默认联网加载 OpenFreeMap，图块编号会反映当前查看的大致区域。FIT 文件与原始轨迹点不会上传。可在「地图样式」关闭在线底图，浏览器会记住开关状态。断网时仍可查看内置的沪苏与莱茵河上游区域底图。</p><p class="muted">示例根据公开路网模拟，配速与爬升均为模拟值，仅用于演示。底图 © OpenStreetMap contributors · OpenMapTiles · OpenFreeMap</p></div>`)
$('example').onclick=()=>{
 if(!pop($('example'),Object.entries(demos).map(([k,name])=>`<button data-sample="${k}">${name} · ${k==='europe'?europeanRides.length:sample.length} 条${sampleKey===k?icon('Check',16):''}</button>`).join('')+'<p class="demoHelp">模拟路线仅用于演示。导入 FIT 后自动替换示例。</p>'))return
 for(const el of menu.querySelectorAll('[data-sample]'))el.onclick=()=>{
  menu.hidden=true;sampleData(el.dataset.sample)
 }
}
$('upload').onclick=()=>$('files').click()
dialog.addEventListener('click',e=>{if(e.target.closest('#add')){dialog.close();$('files').click()}})
$('files').onchange=e=>{ingest([...e.target.files]);e.target.value=''}
let drag=0
document.ondragenter=e=>{if(e.dataTransfer.types.includes('Files')){e.preventDefault();drag++;$('drop').hidden=false}}
document.ondragover=e=>e.preventDefault()
document.ondragleave=()=>{if(--drag<=0){drag=0;$('drop').hidden=true}}
document.ondrop=e=>{e.preventDefault();drag=0;$('drop').hidden=true;if(dialog.open)dialog.close();ingest([...e.dataTransfer.files])}
async function ingest(files){
 if(!files.length||busy)return
 if(files.reduce((n,f)=>n+f.size,0)>maxImportBytes)return msg('本次文件超过 256 MB，请分批导入')
 busy=true;$('upload').disabled=true
 const errors=[],incoming=[],ids=new Set(demo?[]:all.map(r=>r.id));let dup=0
 try{
  await geography
  for(let file of files){
    try{
     if(file.size>maxImportBytes)throw Error('文件超过 256 MB，请分批导入')
     if(!/\.(fit|zip)$/i.test(file.name))throw Error('请选择 FIT 或 ZIP 文件')
     msg('正在解析 '+file.name,0)
     let entries=unpack(new Uint8Array(await file.arrayBuffer()),file.name)
     for(let i=0;i<entries.length;i++){
      const [name,b]=entries[i];entries[i]=null
      if(i%8===0){msg('已识别 '+incoming.length+' 条骑行记录…',0);await new Promise(done=>setTimeout(done,5))}
      try{for(let r of parseFit(b,name)){
       if(ids.has(r.id)){dup++;continue}
       ids.add(r.id);incoming.push(prepare(r));delete r.segments
      }}catch(e){errors.push(name+' · '+e.message)}
     }
    }catch(e){errors.push(file.name+' · '+e.message)}
  }
  if(incoming.length){
   if(demo){demo=false;all=[];chosen.clear()}
   all.push(...incoming);incoming.forEach(r=>chosen.add(r));resetFilter();redraw();setTab(false);$('records').scrollTop=0
  }
  msg(`导入 ${incoming.length} 条记录`+(dup?'，已跳过 '+dup+' 条重复记录':''))
  if(errors.length)modal('导入结果',`<p>已导入 ${incoming.length} 条，重复 ${dup} 条。以下文件未导入。</p><div class="errors">${errors.map(e=>'<p>'+esc(e)+'</p>').join('')}</div>`)
 }finally{busy=false;$('upload').disabled=false}
}
function manage(clear){
 modal(clear?'清空记录':'管理记录',`<p>${clear?'清空当前页面的全部骑行记录？':'可移除勾选的 '+sel.length+' 条记录，或恢复示例地图。恢复示例会清空当前记录。'}原始文件不受影响。</p><div class="buttons">${!clear?'<button id="examples" class="button">恢复示例</button>':'<button class="button" id="cancel">取消</button>'}<button id="remove" class="button danger" ${!clear&&!sel.length?'disabled':''}>${clear?'确认清空':'移除所选'}</button></div>`)
 $('remove').onclick=()=>{all=clear?[]:all.filter(r=>!sel.includes(r));demo=false;chosen=new Set(all);dialog.close();resetFilter();redraw()}
 if(clear)$('cancel').onclick=()=>dialog.close();else $('examples').onclick=()=>{dialog.close();sampleData()}
}
$('clear').onclick=()=>manage(true);$('manage').onclick=()=>manage(false)
function detail(r){
 const geo=classify(r)
 modal('骑行详情',`<label>记录名称<input id="titleEdit" maxlength="60" value="${esc(r.title)}"></label><div class="details">${[['骑行范围',types[rideType(r)]],['国家和地区',geo.countries.join('、')||'—'],['途经城市',geo.cities.map(c=>c.name).join('、')||'—'],['出发时间',new Date(r.start).toLocaleString('zh-CN',{hour12:false})],['骑行距离',fmt(r.km)+' km'],['骑行时间',hms(r.seconds)],['计算依据',r.mode],['均速',r.seconds?fmt(r.km*3600/r.seconds,1)+' km/h':'—'],['累计爬升',r.up+' m'],['平均心率',r.hr?r.hr+' bpm':'—'],['平均功率',r.power?r.power+' W':'—']].map(([k,v])=>`<div class="between">${k}<b>${v}</b></div>`).join('')}</div><div class="buttons"><button class="button" id="single">仅选择本次</button><button class="button primary" id="rename">保存名称</button></div>`)
 $('single').onclick=()=>{dialog.close();chosen=new Set([r]);redraw();setTab(false)}
 $('rename').onclick=()=>{r.title=$('titleEdit').value.trim()||r.title;dialog.close();redraw()}
}
function download(blob,name){
 let a=document.createElement('a');a.download=name;a.href=URL.createObjectURL(blob);document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
const annualPlan=rides=>planFilm(rides,p=>near(p,0,2))
function chapterName(p){
 if(p.type==='cross')return p.title.endsWith('跨城')?p.title:'跨城骑行'
 if(p.type==='international')return p.title.replaceAll(' / ',' · ')
 if(p.type==='district')return p.city+' · '+p.title
 return p.title
}
function chapterTable(plan){
 const groups=plan.parts.slice(1,-1)
 const maxKm=Math.max(...groups.map(p=>p.stats.km),.001)
 const rows=groups.map(p=>{
  const {km,moving,speed}=p.stats
  const showScope=p.type==='cross'||p.type==='country'||(p.locations.length>1&&!p.locations.every(name=>p.title.includes(name)))
  const scope=showScope?p.locations.slice(0,5).join('、')+(p.locations.length>5?'等 '+p.locations.length+(p.type==='international'?' 国':' 城'):''):''
  return `<tr><td><strong>${esc(chapterName(p))}</strong>${scope?'<small>'+esc(scope)+'</small>':''}</td><td>${p.rides.length}</td><td><div class="mileage"><i style="--amount:${100*km/maxKm}%"></i>${fmt(km)}</div></td><td>${hms(moving)}</td><td>${speed?fmt(speed,1):'—'}</td></tr>`
 }).join('')
 return `<section class="panel areas"><div class="between"><h3>城市与片区</h3><small>${plan.countries.length>1?plan.countries.length+' 国　·　':''}${plan.places.length?plan.places.length+' 座城市　·　':''}${plan.count} 组</small></div>
 <div class="scroll"><table><thead><tr><th>成片分组</th><th>次数</th><th>里程 / km</th><th>骑行时间</th><th>均速 / km/h</th></tr></thead><tbody>${rows}</tbody></table></div>
 <p>跨城和跨国骑行分别统计，每次骑行只计一次。${plan.countries.some(c=>c!=='中国')?'境外地名按邻近城市估算。':''}</p>
 ${plan.countries.length>1?'<details class="visited"><summary>途经国家与城市</summary><p>'+esc(plan.countries.join(' · '))+'</p><p>'+esc(plan.places.join('、'))+'</p></details>':''}</section>`
}
function drawAnalysis(){
 let page=$('analytics')
 if(!sel.length){page.innerHTML='<div class="empty">请选择骑行记录以查看统计</div>';return}
 const groups=new Map()
 for(let r of sel){let k=date(r.start,'-').slice(0,7);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r)}
 let d=[...groups].map(([k,a])=>[k,totals(a).km]),max=Math.max(...d.map(a=>a[1]),1)
 const plan=annualPlan(sel),membership=new Map()
 for(const part of plan.parts.slice(1,-1))for(const r of part.rides)membership.set(r,chapterName(part))
 const longest=[...sel].sort((a,b)=>b.km-a.km)[0],total=totals(sel)
 page.innerHTML=`<div class="between"><h2>骑行分析</h2><button class="button" id="csv">${icon('FileDown')}导出明细</button></div><div class="anStats">${[['骑行次数',sel.length,'次'],['最长单次',fmt(longest.km),'km'],['平均单次',fmt(total.km/sel.length),'km']].map(([k,v,u])=>`<section><span>${k}</span><b>${v}<em>${u}</em></b></section>`).join('')}</div>${chapterTable(plan)}<section class="panel"><h3>月度里程 <small>km</small></h3><div class="bars">${d.map(([k,x])=>`<div><span>${fmt(x,1)}</span><i style="height:${x/max*76}%"></i><small>${k}</small></div>`).join('')}</div></section>
 <section class="panel"><h3>骑行明细</h3><div class="scroll"><table><thead><tr>${['日期','路线','成片分组','里程 / km','骑行时间','均速 / km/h','爬升 / m','时间依据'].map(k=>'<th>'+k+'</th>').join('')}</tr></thead><tbody>${sel.slice().reverse().map((r,i)=>`<tr><td>${date(r.start)}</td><td><button data-row="${i}">${esc(r.title)}</button></td><td>${esc(membership.get(r))}</td><td>${fmt(r.km)}</td><td>${hms(r.seconds)}</td><td>${r.seconds?fmt(3600*r.km/r.seconds,1):'—'}</td><td>${r.up}</td><td>${r.mode}</td></tr>`).join('')}</tbody></table></div></section>`
 page.querySelectorAll('[data-row]').forEach(b=>b.onclick=()=>detail(sel.at(-1-Number(b.dataset.row))))
 $('csv').onclick=()=>{
  let rows=[['日期','名称','成片分组','骑行范围','国家和地区','途经城市','里程 (km)','骑行时间','均速 (km/h)','爬升 (m)','计时依据'],...sel.map(r=>[date(r.start),r.title,membership.get(r),types[rideType(r)],classify(r).countries.join("、"),classify(r).cities.map(c=>c.name).join("、"),r.km.toFixed(5),hms(r.seconds),r.seconds?(3600*r.km/r.seconds).toFixed(2):'',r.up,r.mode])]
  download(new Blob(['\ufeff'+rows.map(row=>row.map(v=>'"'+String(v).replace(/^\s*[=+@-]/,"'$&").replace(/"/g,'""')+'"').join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),'骑行明细.csv')
 }
}
function setTab(flag){
 if(innerWidth<=760)window.scrollTo({top:0})
 analysis=flag;$('mapTab').classList.toggle('active',!flag);$('analysisTab').classList.toggle('active',flag);$('mapPage').hidden=flag;$('analytics').hidden=!flag
 if(flag)drawAnalysis();else resize()
}
$('mapTab').onclick=()=>setTab(false);$('analysisTab').onclick=()=>setTab(true)
const geography=loadRegion().catch(()=>msg('离线底图未能加载，请检查网络后重试。')).then(()=>{mapReady=true;if(demo)sampleData();invalidate()})


function poster(canvas,rides,pins,layout,title,statsOn,pinsOn){
 const {W,H,compact,full,y1,y2,mid,v}=layout,factor=2
 if(!v.sheet?.length)throw Error('底图未加载完整')
 canvas.width=W*factor;canvas.height=H*factor
 let c=canvas.getContext('2d');c.scale(factor,factor)
 const back={dark:'#0d0d0d',night:'#0c1b18',light:'#f5f3ed'}[theme],ink=theme==='light'?'#181915':'#f6f6f4',muted=theme==='light'?'#595856':'#b9babb'
 base(c,v,W,H,theme)
 const grad=c.createLinearGradient(0,0,0,H)
 const stops=statsOn?[[0,1],[y1*.42,.97],[y1*.84,.65],[y1+30,.12],[mid,.04],[y2-(y2-y1)*.21,.13],[y2,.76],[Math.min(H-2,y2+99),1],[H,1]]:[[0,.28],[H*.12,0],[H*.88,0],[H,.89]]
 for(let [y,a] of stops)grad.addColorStop(y/H,back+Math.round(a*255).toString(16).padStart(2,'0'))
 c.fillStyle=grad;c.fillRect(0,0,W,H)
 lines(c,v,W,H,rides,color,glow,1,rides.length>25?1.63:1.37,null,false)
 const zh='"PingFang SC","Microsoft YaHei",sans-serif'
 function text(val,x,y,size,co=ink,face=zh,weight=600,slant=false,max=960,align='left',stroke=false){
  c.save();c.translate(x,y)
  c.fillStyle=co;c.font=weight+' '+size+'px '+face;c.textAlign=align;c.textBaseline='alphabetic'
  if(slant)c.transform(1,0,-.13,1,0,0)
  if(stroke){c.lineJoin='round';c.lineWidth=9;c.strokeStyle=back;c.strokeText(val,0,0,max)}
  c.fillText(val,0,0,max);let w=c.measureText(val).width;c.restore();return Math.min(w,max)
 }
 if(pinsOn&&pins.length&&statsOn){
  const used=[]
  for(let [i,{pt,n,dx,dy}] of pins.entries()){
   let x=(pt[0]-v.x)*v.k+540,y=(pt[1]-v.y)*v.k+H/2
   const sz=i<2?43:36
   if(x<312&&dx<0)dx=-dx;if(x>763&&dx>0)dx=-dx
   if(x>810&&dy<0)dy-=95
   if(x<185&&dy>0)dy+=70
   let sign=Math.sign(dx),q=x+dx,r=Math.max(y1+49,Math.min(y2-35,y+dy*(compact?.72:1)))
   q=Math.min(888,Math.max(193,q))
   let xx=q+22*sign,xc=xx+sign*Math.min(151,sz*n.length)/2
   for(let p of used)if(Math.abs(xc-p[0])<182&&Math.abs(r-p[1])<64)r+=r>mid?-75:75
   used.push([xc,r])
   c.beginPath();c.moveTo(x,y);c.lineTo(q,r);c.lineTo(q+sign*14,r);c.lineWidth=5;c.strokeStyle=back;c.stroke()
   c.lineWidth=1.8;c.strokeStyle=ink;c.stroke()
   for(let [rad,co] of [[15,color],[12,back],[6,ink]]){c.fillStyle=co;c.beginPath();c.arc(x,y,rad,0,Math.PI*2);c.fill()}
   text(n,xx,r+14,sz,i<2?ink:color,zh,750,false,151,sign===1?'left':'right',true)
  }
 }else if(pinsOn)mapLabels(c,v,W,H,theme,1.8,true)
 if(statsOn){
  const start=date(rides[0].start),end=date(rides.at(-1).start)
  let y=full?143:compact?72:88
  c.save();c.translate(66,y);c.transform(1,0,-.48,1,0,0);c.fillStyle=color
  for(let i=0;i<3;i++){c.globalAlpha=.62+i*.19;c.fillRect(i*17,-34,12,34)}c.restore()
  text(start.slice(0,4),146,y,46,ink,'Barlow');text('公 路 骑 行 手 记',271,y-2,28,ink,zh,600,false,236)
  text(start.slice(0,4)===end.slice(0,4)?start.slice(5)+'  —  '+end.slice(5):start+' — '+end,1014,y,28,ink,'monospace',600,false,480,'right')
  if(!compact)text(rides.length===1?'单次骑行记录':start.slice(0,4)!==end.slice(0,4)||!pins.length?'我的骑行足迹':'这一年，骑过的城市',66,full?253:160,34,color)
  let ty=full?399:compact?197:285,ts=compact?109:129
  let parts=title.trim().split(/\s*\/\s*/)
  if(parts.length===2&&parts.every(x=>x.length<=3)){
    let w=text(parts[0],55,ty,ts,ink,zh,900,true,378)
    text('/',94+w,ty,ts,color,'Barlow',600,true)
    text(parts[1],171+w,ty,ts,ink,zh,900,true,395)
  }else text(title.trim()||'骑行足迹',54,ty,ts,ink,zh,900,true,930)
  const nations=Array.from(new Set(rides.flatMap(r=>classify(r).countries)))
  const extra=nations.length>1?nations.slice(0,5).concat(nations.length>5?['等']:[]):pins.filter(p=>!title.includes(p.n)).map(p=>p.n)
  if(!compact&&extra.length&&pinsOn){
   text('途经',66,full?487:345,30,muted)
   text(extra.join('  ·  '),161,full?488:345,34,ink,zh,600,false,847)
  }
  const sum=totals(rides),dy=full?1515:compact?865:1154
  text('累计里程',68,dy-(compact?110:151),33,color)
  const num=fmt(sum.km),fw=text(num,53,dy,compact?135:185,ink,'Barlow',700,true,770)
  text('km',fw+81,dy,46,color,'Race',800,true)
  const sy=H-(full?326:compact?157:216)
  for(let [x,key,val,u] of [[66,'骑行次数',rides.length,'次'],[335,'骑行时间',hms(sum.sec),''],[746,'均速',sum.avg?fmt(sum.avg,1):'—','km/h']]){
    text(key,x,sy,compact?28:31,muted)
    let yy=sy+(compact?64:84),wd=text(val,x-2,yy,compact?64:83,ink,'Barlow',600,false,x===335?370:175)
    if(u)text(u,x+wd+9,yy,30,color,u==='次'?zh:'Race',650)
  }
  c.fillStyle=muted;c.globalAlpha=.42;c.fillRect(66,H-(full?164:compact?65:91),948,1.5);c.globalAlpha=1
 }
 text('OpenFreeMap   © OpenMapTiles   ·   © OpenStreetMap contributors',540,H-(full?92:compact?24:41),21,muted,'Arial',500,false,970,'center')
}
$('export').onclick=async()=>{
 if(!sel.length)return
 const a=actives(),plan=annualPlan(a),pins=plan.pins
 let title=a.length===1?a[0].title:plan.title
 modal('导出地图',`<div class="exportGrid"><div class="proof"><canvas id="preview" aria-label="导出图片预览" hidden></canvas><div id="coverStatus" role="status"></div></div><div class="exportOpts"><label>封面标题<input id="caption" value="${esc(title)}" maxlength="22"></label>
 <div class="ratio"><span>图片比例</span><div class="tabs" id="aspects">${['3:4','9:16','1:1'].map((x,i)=>`<button data-aspect="${x}" class="${i?'':'current'}">${x}</button>`).join('')}</div></div>
 <label class="param"><input type="checkbox" id="statsOn" checked> 显示骑行数据</label><label class="param"><input type="checkbox" id="pinsOn" ${labels?'checked':''}> 显示地名</label>
 <p id="size" class="muted"></p><button class="button" id="retryMap" hidden>重试加载底图</button><button class="button primary" id="save" disabled>${icon('Download')}下载 PNG</button><button id="filmFromExport" class="button">${icon('Play')}预览并导出视频</button></div></div>`,true)
 const canvas=$('preview'),stats=$('statsOn'),pinsOn=$('pinsOn'),caption=$('caption')
 const save=$('save'),retry=$('retryMap'),info=$('size'),status=$('coverStatus')
 let aspect='3:4',job,layout,revision=0
 const cancel=()=>{job?.abort();layout=null;revision++}
 dialog.addEventListener('close',cancel,{once:true})
 $('filmFromExport').onclick=()=>{cancel();openMovie()}
 function render(){
  if(!layout||!canvas.isConnected)return
  revision++
  poster(canvas,a,pins,layout,caption.value,stats.checked,pinsOn.checked)
  canvas.hidden=false;status.hidden=true;save.disabled=false
  info.textContent=a.length+' 条轨迹  ·  '+canvas.width+' × '+canvas.height+' px'
 }
 async function refresh(){
  cancel()
  job=new AbortController()
  const {signal}=job
  const next=posterLayout(a,aspect,stats.checked)
  caption.disabled=!stats.checked
  save.disabled=true;retry.hidden=true;canvas.hidden=true;status.hidden=false
  status.textContent='正在准备完整底图…';info.textContent=''
  try{
   await Promise.all([
    prepareFrame(next.v,next.W,next.H,online,signal,(current,total)=>{
     if(!signal.aborted)status.textContent='正在加载底图　'+current+' / '+total
    }),
    document.fonts.load('700 185px Barlow'),document.fonts.load('800 italic 46px Race')
   ])
   if(signal.aborted||!canvas.isConnected)return
   layout=next;render()
  }catch(e){
   if(signal.aborted||!canvas.isConnected)return
   layout=null;save.disabled=true;status.hidden=false;retry.hidden=false
   status.textContent=online?'底图未加载完整，暂时无法导出。':'离线底图没有覆盖整张封面。'
   retry.textContent=online?'重试加载底图':'开启在线底图并重试'
  }
 }
 caption.oninput=pinsOn.onchange=render
 stats.onchange=refresh
 retry.onclick=()=>{if(!online)setOnline(true);refresh()}
 $('aspects').querySelectorAll('button').forEach(b=>b.onclick=()=>{
  aspect=b.dataset.aspect;$('aspects').querySelector('.current').classList.remove('current')
  b.classList.add('current');refresh()
 })
 save.onclick=async()=>{
  if(!layout||save.disabled)return
  const at=revision,title=caption.value
  save.disabled=true
  try{
   const blob=await new Promise(done=>canvas.toBlob(done,'image/png'))
   if(at!==revision||!canvas.isConnected||!dialog.open)return
   if(!blob)throw Error()
   download(blob,(title.trim()||'骑行地图').replace(/[\\/:*?"<>|]+/g,'-')+'-'+aspect.replace(':','x')+'.png')
   dialog.close();msg('已生成高清地图')
  }catch{if(at===revision)info.textContent='图片保存失败，请重试。'}
  finally{if(at===revision)save.disabled=false}
 }
 refresh()
}

// A preview and its download always use the very same in-memory MP4, including the soundtrack.
let cachedFilm=null,movieJob=null
function forgetMovie(){
 if(cachedFilm)URL.revokeObjectURL(cachedFilm.url)
 cachedFilm=null
}
function closeMovie(){
 movieJob?.abort()
 movieJob=null
 const player=$('filmVideo')
 if(player){player.pause();player.removeAttribute('src');player.load()}
}
dialog.addEventListener('close',closeMovie)
window.addEventListener('pagehide',e=>{if(!e.persisted){closeMovie();forgetMovie()}})
async function openMovie(){
 if(!sel.length||busy)return
 closeMovie()
 const controller=movieJob=new AbortController(),{signal}=controller
 const rides=actives(),options={theme,color,glow,labels,online}
 const plan=annualPlan(rides)
 const key=JSON.stringify([options,rides.map(r=>[r.id,r.title])])
 if(cachedFilm&&cachedFilm.key!==key)forgetMovie()
 const title=plan.title.split(' / ').join('·').replace(/[\\/:*?"<>|]/g,'-')
 const cuts=plan.parts.map((s,i)=>`<button data-cut="${i}" title="${s.kind==='chapter'?esc(s.locations.join('、'))+'　·　'+fmt(s.stats.km)+' km':''}" disabled><span>${i===0?'序':i===plan.parts.length-1?'终':pad(i)}</span><b>${esc(i===0?'全图概览':s.kind==='closing'?'骑行汇总':chapterName(s))}</b><small>${s.kind==='chapter'?s.rides.length+' 次':''}</small></button>`).join('')
 modal('成片预览',`<div class="film">
 <div class="screen">
  <canvas id="filmCover" aria-label="视频封面" width="540" height="960"></canvas>
  <video id="filmVideo" playsinline controls preload="auto" hidden aria-label="竖屏骑行成片"></video>
  <div id="filmLoad" role="status"><span id="filmText">正在准备地图</span><progress id="filmProgress" max="100" value="0"></progress></div>
 </div>
 <div class="filmRight">
  <div><h3>${esc(plan.title)}</h3><p>${rides.length} 次骑行　·　${fmt(plan.stats.km)} km</p></div>
  <div class="filmCuts" aria-label="跳转至段落">${cuts}</div>
  <div class="filmEnd"><p id="filmInfo">9:16 竖屏　·　12 秒　·　竞速配乐</p>
  <button id="saveFilm" class="button primary" disabled>${icon('Download')}下载 MP4</button></div>
 </div>
 </div>`,true)
 dialog.classList.add('movieDialog')
 const video=$('filmVideo'),save=$('saveFilm'),load=$('filmLoad'),status=$('filmText')
 const chapters=Array.from(dialog.querySelectorAll('[data-cut]'))
 const setProgress=f=>{
  if(signal.aborted)return
  const pct=Math.min(99,Math.floor(100*f))
  status.textContent='本机生成中　'+pct+'%'
  $('filmProgress').value=pct
 }
 try{
  if(!cachedFilm){
   const result=await createFilm(plan,options,signal,setProgress,$('filmCover'))
   if(signal.aborted)return
   cachedFilm={key,url:URL.createObjectURL(result.blob),...result}
  }
  const film=cachedFilm
  video.src=film.url
  await new Promise((resolve,reject)=>{
   video.onloadedmetadata=resolve
   video.onerror=()=>reject(Error('无法播放这个视频，请重试。'))
   signal.addEventListener('abort',()=>reject(signal.reason),{once:true})
  })
  if(signal.aborted)return
  if(Math.abs(video.duration-12)>.08||video.videoWidth!==film.width||video.videoHeight!==film.height)throw Error('成片校验失败，请重试。')
  $('filmCover').hidden=true;load.hidden=true;video.hidden=false
  $('filmInfo').textContent=film.width+' × '+film.height+'　·　'+film.fps+' fps　·　'+(film.blob.size/1048576).toFixed(1)+' MB'
  const sync=()=>{
   const active=plan.parts.findLastIndex(p=>p.start<=video.currentTime*60+.001)
   chapters.forEach((b,i)=>b.classList.toggle('active',active===i))
  }
  video.ontimeupdate=video.onseeked=sync;sync()
  chapters.forEach((b,i)=>{
   b.disabled=false
   b.onclick=()=>{video.currentTime=plan.parts[i].start/60;sync();video.play().catch(()=>{})}
  })
  save.disabled=false
  save.onclick=()=>{
   const a=document.createElement('a')
   a.href=video.src
   a.download='RIDELINE-'+title+'-'+rides.length+'次骑行.mp4'
   document.body.append(a);a.click();a.remove()
  }
  try{await video.play()}catch{
   if(signal.aborted)return
   video.muted=true;video.play().catch(()=>{})
  }
 }catch(e){
  if(signal.aborted)return
  console.error(e)
  forgetMovie()
  $('filmProgress').hidden=true
  status.textContent=e.name==='Error'?e.message:'视频编码中断，请重试。'
  save.textContent='重新生成';save.disabled=false;save.onclick=openMovie
 }
}
$('play').onclick=openMovie
