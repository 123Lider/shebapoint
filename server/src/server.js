import 'dotenv/config';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import jwt from '@fastify/jwt';
import rateLimit from '@fastify/rate-limit';
import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import fs from 'node:fs';
import staticPlugin from '@fastify/static';
import path from 'node:path';

const app = Fastify({ logger: true, trustProxy: true });
const dataDir = path.resolve(process.env.DATA_DIR || './data'); fs.mkdirSync(dataDir, { recursive: true });
const db = new Database(path.join(dataDir, 'shebapoint.sqlite'));
db.pragma('journal_mode = WAL'); db.pragma('foreign_keys = ON');
db.exec(`CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, phone TEXT UNIQUE NOT NULL, role TEXT NOT NULL DEFAULT 'customer', created_at TEXT NOT NULL, last_login_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS otp_codes (phone TEXT PRIMARY KEY, code_hash TEXT NOT NULL, expires_at INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS requests (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, type TEXT NOT NULL, title TEXT NOT NULL, phone TEXT NOT NULL, fields TEXT NOT NULL, documents TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'Pending', created_at TEXT NOT NULL, updated_at TEXT NOT NULL, FOREIGN KEY(user_id) REFERENCES users(id));
CREATE INDEX IF NOT EXISTS idx_requests_user_date ON requests(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_requests_date ON requests(created_at DESC);`);
for (const statement of ["ALTER TABLE users ADD COLUMN name TEXT NOT NULL DEFAULT ''", "ALTER TABLE users ADD COLUMN pin_hash TEXT NOT NULL DEFAULT ''"]) { try { db.exec(statement); } catch {} }
const services = [
 {id:'birth-correction',title:'জন্ম নিবন্ধন সংশোধন',icon:'document',kind:'assistance',url:'/customer/pages/birth-correction.html',official:'https://bdris.gov.bd/'},
 {id:'birth-application',title:'জন্ম নিবন্ধন আবেদন',icon:'person',kind:'assistance',url:'/customer/pages/birth-application.html',official:'https://bdris.gov.bd/'},
 {id:'nid-correction',title:'NID সংশোধন',icon:'id-card',kind:'assistance',url:'/customer/pages/nid-correction.html',official:'https://services.nidw.gov.bd/'},
 {id:'nid-application',title:'নতুন NID আবেদন',icon:'form',kind:'assistance',url:'/customer/pages/nid-application.html',official:'https://services.nidw.gov.bd/'},
 {id:'nid-pdf',title:'NID PDF',icon:'file',kind:'assistance',url:'/customer/pages/nid-pdf.html',official:'https://services.nidw.gov.bd/'},
 {id:'passport',title:'ই-পাসপোর্ট আবেদন সহায়তা',icon:'passport',kind:'external',url:'https://www.epassport.gov.bd/',official:'https://www.epassport.gov.bd/'},
 {id:'land',title:'ভূমি সেবা, নামজারি ও খাজনা',icon:'home',kind:'external',url:'https://land.gov.bd/',official:'https://land.gov.bd/'},
 {id:'tax-return',title:'ই-রিটার্ন / আয়কর',icon:'card',kind:'external',url:'https://etaxnbr.gov.bd/',official:'https://etaxnbr.gov.bd/'},
 {id:'police-clearance',title:'পুলিশ ক্লিয়ারেন্স',icon:'police',kind:'external',url:'https://pcc.police.gov.bd/',official:'https://pcc.police.gov.bd/'},
 {id:'driving-license',title:'ড্রাইভিং লাইসেন্স সহায়তা',icon:'car',kind:'external',url:'https://bsp.brta.gov.bd/',official:'https://bsp.brta.gov.bd/'},
 {id:'national-portal',title:'জাতীয় সেবা পোর্টাল',icon:'flag',kind:'external',url:'https://services.gov.bd/',official:'https://services.gov.bd/'}
];
await app.register(cors, { origin: process.env.CORS_ORIGIN?.split(',') || true });
await app.register(helmet); await app.register(rateLimit, { max: 100, timeWindow: '1 minute' });
await app.register(staticPlugin, { root: path.resolve(process.cwd(), '..'), prefix: '/', decorateReply: false });
await app.register(jwt, { secret: process.env.JWT_SECRET || 'change-this-secret-in-production' });
app.decorate('auth', async req => { try { req.user = await req.jwtVerify(); } catch { throw app.httpErrors.unauthorized('লগইন প্রয়োজন'); } });
app.decorate('adminAuth', async req => { await app.auth(req); if (req.user.role !== 'admin') throw new Error('Administrator access required'); });
const hash = (v) => crypto.createHash('sha256').update(v).digest('hex');
const validPhone = v => /^01\d{9}$/.test(String(v).replace(/[\s-]/g,''));
const validPin = v => /^\d{4}$/.test(String(v));
const tokenFor = user => app.jwt.sign({id:user.id,phone:user.phone,role:user.role,name:user.name});
app.get('/health', async () => ({ ok:true, service:'shebapoint-api', database:'sqlite-wal' }));
const adminPath = String(process.env.ADMIN_PATH || '/admin').replace(/^\//,'').replace(/\/$/,'') || 'admin';
app.get(`/${adminPath}`, async (req, reply) => reply.sendFile('admin/index.html'));
app.get(`/${adminPath}/`, async (req, reply) => reply.sendFile('admin/index.html'));
app.get('/api/services', async () => ({ services }));
app.post('/api/auth/register', async (req, reply) => { const name=String(req.body?.name||'').trim(), phone=String(req.body?.phone||'').replace(/[\s-]/g,''), pin=String(req.body?.pin||''); if(name.length<2||name.length>80) return reply.code(400).send({error:'নাম ২ থেকে ৮০ অক্ষরের মধ্যে হতে হবে'}); if(!validPhone(phone)) return reply.code(400).send({error:'সঠিক বাংলাদেশি মোবাইল নম্বর দিন'}); if(!validPin(pin)) return reply.code(400).send({error:'PIN অবশ্যই ৪ সংখ্যার হতে হবে'}); if(db.prepare('SELECT id FROM users WHERE phone=?').get(phone)) return reply.code(409).send({error:'এই নম্বর দিয়ে ইতিমধ্যে অ্যাকাউন্ট আছে'}); const id=crypto.randomUUID(), now=new Date().toISOString(); db.prepare('INSERT INTO users (id,name,phone,pin_hash,role,created_at,last_login_at) VALUES (?,?,?,?,?,?,?)').run(id,name,phone,hash(pin),'customer',now,now); return reply.code(201).send({token:tokenFor({id,name,phone,role:'customer'}),user:{id,name,phone,role:'customer'}}); });
app.post('/api/auth/login', async (req, reply) => { const phone=String(req.body?.phone||'').replace(/[\s-]/g,''), pin=String(req.body?.pin||''); if(!validPhone(phone)||!validPin(pin)) return reply.code(400).send({error:'মোবাইল নম্বর ও ৪ সংখ্যার PIN দিন'}); const user=db.prepare('SELECT * FROM users WHERE phone=?').get(phone); if(!user||user.pin_hash!==hash(pin)) return reply.code(401).send({error:'মোবাইল নম্বর বা PIN সঠিক নয়'}); db.prepare('UPDATE users SET last_login_at=? WHERE id=?').run(new Date().toISOString(),user.id); return {token:tokenFor(user),user:{id:user.id,name:user.name,phone:user.phone,role:user.role}}; });
app.post('/api/auth/admin-login', async (req, reply) => { const password=String(req.body?.password||''); if(!process.env.ADMIN_PASSWORD||password!==process.env.ADMIN_PASSWORD) return reply.code(401).send({error:'অ্যাডমিন পাসওয়ার্ড সঠিক নয়'}); const user={id:'admin',name:'Administrator',phone:'',role:'admin'}; return {token:tokenFor(user),user}; });
app.post('/api/auth/request-otp', async (req, reply) => { const phone=String(req.body?.phone||'').replace(/[\s-]/g,''); if(!/^01\d{9}$/.test(phone)) return reply.code(400).send({error:'সঠিক বাংলাদেশি মোবাইল নম্বর দিন'}); const code=process.env.NODE_ENV==='production' ? String(crypto.randomInt(100000,999999)) : '123456'; db.prepare('INSERT OR REPLACE INTO otp_codes VALUES (?,?,?,0)').run(phone,hash(code),Date.now()+300000); app.log.info({phone, code: process.env.NODE_ENV==='production'?'[hidden]':code}, 'OTP generated'); return {ok:true, message:'OTP পাঠানো হয়েছে'}; });
app.post('/api/auth/verify-otp', async (req, reply) => { const phone=String(req.body?.phone||'').replace(/[\s-]/g,''); const code=String(req.body?.code||''); const row=db.prepare('SELECT * FROM otp_codes WHERE phone=?').get(phone); if(!row||row.expires_at<Date.now()||row.attempts>=5||hash(code)!==row.code_hash){ if(row) db.prepare('UPDATE otp_codes SET attempts=attempts+1 WHERE phone=?').run(phone); return reply.code(401).send({error:'OTP সঠিক নয় বা মেয়াদ শেষ'}); } const now=new Date().toISOString(); let user=db.prepare('SELECT * FROM users WHERE phone=?').get(phone); if(!user){user={id:crypto.randomUUID(),phone,role:'customer'};db.prepare('INSERT INTO users VALUES (?,?,?,?,?)').run(user.id,phone,user.role,now,now);} else db.prepare('UPDATE users SET last_login_at=? WHERE id=?').run(now,user.id); db.prepare('DELETE FROM otp_codes WHERE phone=?').run(phone); return {token:app.jwt.sign({id:user.id,phone,role:user.role}),user:{id:user.id,phone,role:user.role}}; });
app.get('/api/requests', {preHandler:[app.auth]}, async req => ({requests:db.prepare('SELECT id,type,title,phone,fields,documents,status,created_at as createdAt,updated_at as updatedAt FROM requests WHERE user_id=? ORDER BY created_at DESC').all(req.user.id).map(r=>({...r,fields:JSON.parse(r.fields),documents:JSON.parse(r.documents)}))}));
app.post('/api/requests', {preHandler:[app.auth]}, async (req, reply) => { const b=req.body||{}; if(!b.type||!b.title) return reply.code(400).send({error:'সেবার তথ্য অসম্পূর্ণ'}); const id='SP-'+crypto.randomUUID().slice(0,8).toUpperCase(), now=new Date().toISOString(); db.prepare('INSERT INTO requests VALUES (?,?,?,?,?,?,?,?,?,?)').run(id,req.user.id,b.type,b.title,req.user.phone,JSON.stringify(b.fields||{}),JSON.stringify(b.documents||[]),'Pending',now,now); return reply.code(201).send({id,status:'Pending'}); });
app.get('/api/admin/requests', {preHandler:[app.adminAuth]}, async () => ({requests:db.prepare('SELECT id,type,title,phone,fields,documents,status,created_at as createdAt,updated_at as updatedAt FROM requests ORDER BY created_at DESC').all().map(r=>({...r,fields:JSON.parse(r.fields),documents:JSON.parse(r.documents)}))}));
app.patch('/api/admin/requests/:id/status', {preHandler:[app.adminAuth]}, async (req, reply) => { const status=String(req.body?.status||''); if(!['Pending','In Review','Completed','Rejected','Cancelled'].includes(status)) return reply.code(400).send({error:'অবৈধ status'}); const result=db.prepare('UPDATE requests SET status=?,updated_at=? WHERE id=?').run(status,new Date().toISOString(),req.params.id); if(!result.changes) return reply.code(404).send({error:'আবেদন পাওয়া যায়নি'}); return {ok:true,status}; });
app.listen({port:Number(process.env.PORT||3000),host:process.env.HOST||'0.0.0.0'}).catch(err=>{app.log.error(err);process.exit(1)});
