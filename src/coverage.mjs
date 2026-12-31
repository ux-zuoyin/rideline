// One logical viewport for the preview, PNG and coverage calculation. Route
// margins determine the camera, but the map must cover the entire sheet.
export function tilesFor(v,w,h,z,max=Infinity){
 const span=2**(12-z)
 const left=Math.floor((v.x-w/(2*v.k))/span),top=Math.floor((v.y-h/(2*v.k))/span)
 const right=Math.ceil((v.x+w/(2*v.k))/span),bottom=Math.ceil((v.y+h/(2*v.k))/span)
 if((right-left)*(bottom-top)>max)return []
 const out=[]
 for(let i=left;i<right;i++)for(let j=top;j<bottom;j++){
  if(i<0||j<0||i>=2**z||j>=2**z)continue
  out.push({z,i,j,key:[z,i,j].join('-')})
 }
 return out
}
export function completeSet(cache,descriptors){
 if(!descriptors.length)return null
 const tiles=[]
 for(const {key} of descriptors){
  const tile=cache.get(key)
  if(!tile)return null
  tiles.push(tile)
 }
 return tiles
}
// Freeze the actual tiles, not cache keys. Panning, cache eviction and a
// cancelled request must never change a preview that is already ready.
export async function assemble(descriptors,cache,request,signal,report=()=>{}){
 const result=new Map()
 let missing=[]
 for(const t of descriptors){
  const existing=cache.get(t.key)
  if(existing)result.set(t.key,existing)
  else missing.push(t)
 }
 const update=()=>report(result.size,descriptors.length)
 signal.throwIfAborted()
 update()
 for(let pass=0;pass<2&&missing.length;pass++){
  const todo=missing;missing=[]
  async function run(){
   while(todo.length){
    signal.throwIfAborted()
    const t=todo.shift()
    let tile
    try{tile=await request(t,signal)}catch{signal.throwIfAborted()}
    signal.throwIfAborted()
    if(!tile){missing.push(t);continue}
    result.set(t.key,tile);update()
   }
  }
  await Promise.all(Array.from({length:Math.min(5,todo.length)},run))
 }
 signal.throwIfAborted()
 return completeSet(result,descriptors)
}
