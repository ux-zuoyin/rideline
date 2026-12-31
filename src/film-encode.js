import {Muxer,ArrayBufferTarget} from 'mp4-muxer'
import music from './race.aac'
import {prepareShot,drawFilmFrame} from './film-draw.js'
import {seconds} from './film-plan.mjs'

// Reuse the original racing mix. The ADTS headers are removed when muxing AAC into MP4.
function addSound(muxer){
 const sampleRate=48000,numberOfChannels=2
 const stamp=i=>Math.min(seconds*1000000,Math.round(i*1024*1000000/sampleRate))
 let i=0,frame=-1
 while(i<music.length&&stamp(frame)<seconds*1000000){
  const n=((music[i+3]&3)<<11)|(music[i+4]<<3)|(music[i+5]>>5)
  if(music[i]!==255||n<=7||i+n>music.length)throw Error('配乐文件不完整')
  if(frame>=0){
   const meta=frame===0?{decoderConfig:{codec:'mp4a.40.2',sampleRate,numberOfChannels,description:new Uint8Array([17,144])}}:undefined
   muxer.addAudioChunkRaw(music.subarray(i+7,i+n),'key',stamp(frame),stamp(frame+1)-stamp(frame),meta)
  }
  frame++;i+=n
 }
 if(stamp(frame)!==seconds*1000000)throw Error('配乐长度不正确')
}
const task=()=>new Promise(done=>setTimeout(done,0))
async function encoderConfig(){
 if(typeof VideoEncoder!=='undefined'&&typeof VideoFrame!=='undefined'){
  for(const [width,height,fps,bitrate,level] of [[1080,1920,60,17800000,'2a'],[1080,1920,30,13000000,'28'],[720,1280,30,7200000,'1f']]){
   for(const profile of ['4d00','4200','6400']){
    const config={codec:'avc1.'+profile+level,width,height,framerate:fps,bitrate,latencyMode:'realtime',avc:{format:'avc'}}
    try{if((await VideoEncoder.isConfigSupported(config)).supported)return config}catch{}
   }
  }
 }
 throw Error('当前浏览器无法编码 H.264。请用支持视频编码的 Chrome 或 Safari 打开。')
}
export async function createFilm(plan,options,signal,onProgress,cover){
 const config=await encoderConfig()
 const {width,height,framerate:fps}=config
 const total=seconds*fps,step=60/fps,stamp=i=>Math.round(i*1000000/fps)
 const target=new ArrayBufferTarget()
 const muxer=new Muxer({target,video:{codec:'avc',width,height,frameRate:fps},audio:{codec:'aac',numberOfChannels:2,sampleRate:48000},fastStart:'in-memory'})
 const canvas=document.createElement('canvas')
 canvas.width=width;canvas.height=height
 const ctx=canvas.getContext('2d',{alpha:false})
 let count=0,failure
 const encoder=new VideoEncoder({
  output(chunk,meta){try{muxer.addVideoChunk(chunk,meta);count++}catch(e){failure=e}},
  error(e){failure=e}
 })
 try{
  encoder.configure(config)
  addSound(muxer)
  await Promise.all([document.fonts.load('700 86px Barlow'),document.fonts.ready])
  let last=performance.now()
  for(const shot of plan.parts){
   signal.throwIfAborted()
   const scene=await prepareShot(shot,options,signal)
   try{
    if(shot.kind==='opening'){
     cover.width=540;cover.height=960
     drawFilmFrame(cover.getContext('2d'),shot,plan,1,scene,options)
    }
    const start=Math.ceil(shot.start/step),end=Math.ceil(shot.end/step)
    for(let frame=start;frame<end;frame++){
     if(performance.now()-last>48||encoder.encodeQueueSize>5){
      onProgress(frame/total)
      do{await task();signal.throwIfAborted();if(failure)throw failure}while(encoder.encodeQueueSize>4)
      last=performance.now()
     }
     signal.throwIfAborted()
     if(failure)throw failure
     drawFilmFrame(ctx,shot,plan,(frame-start)/(end-start-1),scene,options)
     const data=new VideoFrame(canvas,{timestamp:stamp(frame),duration:stamp(frame+1)-stamp(frame)})
     try{encoder.encode(data,{keyFrame:frame===start||frame%fps===0})}finally{data.close()}
    }
   }finally{scene.bg.width=scene.bg.height=1}
  }
  await encoder.flush();signal.throwIfAborted()
  if(failure)throw failure
  if(count!==total)throw Error('视频帧不完整，请重新生成。')
  muxer.finalize()
  return {blob:new Blob([target.buffer],{type:'video/mp4'}),width,height,fps}
 }finally{
  if(encoder.state!=='closed')encoder.close()
  canvas.width=canvas.height=1
 }
}
