import fs from 'node:fs/promises';
import path from 'node:path';
const root=process.cwd();
async function walk(dir){const out=[]; for(const e of await fs.readdir(dir,{withFileTypes:true})){const p=path.join(dir,e.name); if(e.isDirectory() && !['node_modules','.git'].includes(e.name)) out.push(...await walk(p)); else if(e.isFile()) out.push(p)} return out}
const files=await walk(root);
for(const file of files){let s=await fs.readFile(file,'utf8').catch(()=>null); if(s===null) continue; const n=s.replaceAll('/portal/','/portal/').replaceAll('\\portal\\','\\portal\\').replaceAll('api-sync.js','api-sync.js').replaceAll('admin-api.js','admin-api.js').replaceAll('app-config.example.js','app-config.example.js').replaceAll('server','server'); if(n!==s) await fs.writeFile(file,n)}
const renames=[['server','portal'],['api-sync.js','api-sync.js'],['admin-api.js','admin-api.js'],['app-config.example.js','app-config.example.js']];
for(const [a,b] of renames){const matches=(await walk(root)).filter(p=>path.basename(p)===a); for(const p of matches) await fs.rename(p,path.join(path.dirname(p),b)).catch(()=>{})}
console.log('renamed references and paths');
