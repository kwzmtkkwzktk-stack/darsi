const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const types={js:'text/javascript',css:'text/css',html:'text/html',svg:'image/svg+xml',woff:'font/woff',webp:'image/webp',txt:'text/plain'};
http.createServer((req,res)=>{
const url=req.url.split('?')[0];let name=url.slice(1);
res.setHeader('Cache-Control','no-store');
if(url==='/'||url==='/ibn_alhaytham_student_portal.html')name='index.html';
if(url==='/health'||url==='/api/health')return res.end('OK');
if(!/^(index\.html|logo\.svg|style\.css|app\.js|data\.js|img\/\d+\.webp)$/.test(name)){res.writeHead(404);return res.end()}
fs.readFile(path.join(__dirname,name),(err,body)=>{if(err){res.writeHead(404);return res.end()}
res.setHeader('Content-Type',types[name.split('.').pop()]+'; charset=utf-8');res.end(body)})
}).listen(process.env.PORT||3000,'0.0.0.0')
