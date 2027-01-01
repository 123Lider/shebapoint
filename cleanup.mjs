import fs from 'node:fs/promises'; import path from 'node:path';
async function walk(d){let a=[];for(const e of await fs.readdir(d,{withFileTypes:true})){const p=path.join(d,e.name);if(e.isDirectory())a.push(...await walk(p));else if(e.name.endsWith('.html'))a.push(p)}return a}
for(const p of await walk(process.cwd())){let s=await fs.readFile(p,'utf8');s=s.replace(/<script\s+src=["']https:\/\/www\.gstatic\.com\/serverjs[^"']+["']><\/script>/gi,'');s=s.replaceAll('FirebaseData','ServerData').replaceAll('firebase','server').replaceAll('Firebase','Server');await fs.writeFile(p,s)}
