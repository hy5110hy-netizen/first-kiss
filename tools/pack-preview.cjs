const fs=require('node:fs')
const html=fs.readFileSync('dist/index.html','utf8')
if(!html.includes('서린과의 30일')||!html.includes('data:image/png;base64,'))throw Error('Missing embedded story assets')
fs.writeFileSync('dist/First-Kiss.html',html)
