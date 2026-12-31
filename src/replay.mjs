const unit=x=>Math.max(0,Math.min(1,x))
// Decimate each uninterrupted GPS run once, retaining turns, distance and both endpoints.
// Compare each vertex with the position at the same distance on the proposed chord.
export function simplify(points,tolerance){
 const end=points.length-1
 if(end<2)return points
 const keep=new Uint8Array(points.length),stack=[0,end]
 keep[0]=keep[end]=1
 while(stack.length){
  const b=stack.pop(),a=stack.pop(),p=points[a],q=points[b],dist=q[2]-p[2]
  let best=tolerance*tolerance,split=-1
  for(let i=a+1;i<b;i++){
   const v=points[i],f=dist?(v[2]-p[2])/dist:0
   const x=v[0]-p[0]-(q[0]-p[0])*f,y=v[1]-p[1]-(q[1]-p[1])*f,d=x*x+y*y
   if(d>best){best=d;split=i}
  }
  if(split!==-1){keep[split]=1;stack.push(a,split,split,b)}
 }
 return points.filter((_,i)=>keep[i])
}
export function choreography(rides,scale){
 const max=Math.max(...rides.map(r=>r.length),1e-10)
 return rides.map(r=>({
  length:r.length,km:r.km,span:r.length/max,
  parts:r.lines.map(points=>simplify(points,.46/scale))
 })).sort((a,b)=>b.length-a.length)
}

// All coordinates use the unanimated viewport, so moving the camera never triggers a tile request.
export function projectScene(rides,v,w,h){
 const outline=new Path2D()
 const routes=choreography(rides,v.k)
 for(const route of routes)for(let i=0;i<route.parts.length;i++){
  const pts=route.parts[i].map(([x,y,d])=>[(x-v.x)*v.k+w/2,(y-v.y)*v.k+h/2,d])
  route.parts[i]=pts
  outline.moveTo(pts[0][0],pts[0][1])
  for(let j=1;j<pts.length;j++)outline.lineTo(pts[j][0],pts[j][1])
 }
 return {routes,outline}
}

// The leading light follows the recorded path and never connects separate GPS segments.
export function trace(parts,limit,path,tail,tailLength){
 let head
 for(const pts of parts){
  if(pts[0][2]>limit)break
  let a=pts[0]
  path.moveTo(a[0],a[1])
  for(let i=1;i<pts.length;i++){
   const b=pts[i],d=b[2]-a[2],cut=b[2]>limit
   const f=cut?(limit-a[2])/d:1
   const x=a[0]+(b[0]-a[0])*f,y=a[1]+(b[1]-a[1])*f
   path.lineTo(x,y)
   if(tail&&b[2]>limit-tailLength&&d>0){
    const from=unit((limit-tailLength-a[2])/d)
    tail.moveTo(a[0]+(b[0]-a[0])*from,a[1]+(b[1]-a[1])*from)
    tail.lineTo(x,y)
   }
   if(cut)return [x,y]
   a=b
  }
  head=a
 }
 return head
}
