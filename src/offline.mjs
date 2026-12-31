import fs from 'node:fs'
const read=(file,format='utf8')=>fs.readFileSync('dist/'+file,format)
const css=read('styles.css').replace(/url\((\w+\.woff2)\)/g,(_,f)=>'url(data:font/woff2;base64,'+read(f,'base64')+')')
const html=read('index.html').replace('<link rel="stylesheet" href="styles.css">',()=>'<style>'+css+'</style>').replace('<script src="app.js"></script>',()=>'<script>window.rhineBytes="'+read('rhine.bin','base64')+'";window.atlasBytes="'+read('yangtze.bin','base64')+'";</script><script>'+read('app.js').replace(/<\/script/gi,'<\\/script')+'</script>').replace('</body>',()=>'<template id="licences">'+read('NOTICE.txt').replaceAll('&','&amp;').replaceAll('<','&lt;')+'</template></body>')
fs.writeFileSync(process.argv[2]||'RIDELINE.html',html)
