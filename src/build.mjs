import {build} from 'esbuild'
import fs from 'node:fs'
const out='dist/'
fs.mkdirSync(out,{recursive:true})
for(let file of ['styles.css','index.html','rhine.bin','yangtze.bin'])fs.copyFileSync('src/'+file,out+file)
fs.copyFileSync('node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-600-normal.woff2',out+'num.woff2')
fs.copyFileSync('node_modules/@fontsource/barlow/files/barlow-latin-800-italic.woff2',out+'race.woff2')
await build({entryPoints:['src/main.js'],outfile:out+'app.js',bundle:true,loader:{'.aac':'binary','.bin':'binary'},minify:true,target:'es2022',legalComments:'inline'})
let lic='Geographic data © OpenStreetMap contributors, ODbL https://www.openstreetmap.org/copyright\nVector tiles by OpenFreeMap and OpenMapTiles https://openfreemap.org/\n'
lic+='\nPrivate offline ride classification uses simplified boundaries from DataV.GeoAtlas (https://datav.aliyun.com/portal/school/atlas/area_selector), via https://github.com/xiedajian/china-geojson-offline. Rights remain with the source. Boundaries are estimates used for route grouping only.\n'
lic+='\nCountry and place lookup adapted from Natural Earth 1:10m Admin 0 Countries and Populated Places (public domain), https://www.naturalearthdata.com/ . Country recognition and nearby city names are estimates.\n'
lic+='Regional base maps and simulated tracks use OpenFreeMap vector tiles, OpenMapTiles and © OpenStreetMap contributors, ODbL https://www.openstreetmap.org/copyright . Demo journeys are fictional and are not navigation instructions.\n'
for(let p of ['mp4-muxer','@fontsource/barlow','@fontsource/barlow-condensed','lucide','fflate','pbf','@mapbox/point-geometry','@mapbox/vector-tile','resolve-protobuf-schema','protocol-buffers-schema']){
 let dir='node_modules/'+p
 if(!fs.existsSync(dir))continue
 let file=fs.readdirSync(dir).find(f=>/^licen[cs]e/i.test(f))
 if(file)lic+='\n'+p+'\n'+fs.readFileSync(dir+'/'+file,'utf8')
}
fs.writeFileSync(out+'NOTICE.txt',lic)
