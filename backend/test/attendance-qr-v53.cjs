const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../src/attendance-v5-ui/app.js'),'utf8');
const fn=source.slice(source.indexOf('function qrMatrix'),source.indexOf('function drawQr'));
const payload='HSA53:ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopq';
const m=vm.runInNewContext(fn+';qrMatrix(payload)',{TextEncoder,payload});
console.log(payload);for(const row of m)console.log(row.map(v=>v?'1':'0').join(''));
