'use strict';
const fs = require('node:fs');
const crypto = require('node:crypto');
const path = require('node:path');
const root = path.resolve(__dirname,'..');
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
const hash=s=>crypto.createHash('sha256').update(s).digest('base64');
const core=read('src/core.cjs'),app=read('src/app.js');
for(const script of [core,app]) if (/<\/script/i.test(script)) throw new Error('Unsafe embedded script closing tag');
const html=read('src/app.html').replace(/\{\{(CORE_HASH|APP_HASH|CORE|APP)\}\}/g,(_,k)=>({CORE_HASH:hash(core),APP_HASH:hash(app),CORE:core,APP:app})[k]);
const dest=path.join(root,'Quorumrail.html');
if(process.argv.includes('--check')){
  if (read('Quorumrail.html')!==html) throw new Error('Bundle is out of date; run node scripts/build.cjs');
} else fs.writeFileSync(dest,html);
