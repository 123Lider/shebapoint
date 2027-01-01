from __future__ import annotations
import hashlib, hmac, json, os, secrets, sqlite3, time, base64, urllib.request, urllib.parse
import threading
from pathlib import Path
from typing import Any
from fastapi import FastAPI, HTTPException, Request, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[1]
load_dotenv(ROOT / '.env', override=True)
PORTAL = ROOT
DATA = Path(os.getenv('DATA_DIR', str(ROOT / 'data'))); DATA.mkdir(exist_ok=True)
DB = DATA / 'shebapoint.sqlite'
JWT_SECRET = os.getenv('JWT_SECRET', 'change-this-secret-in-production')
ADMIN_PASSWORD = os.getenv('ADMIN_PASSWORD', '')
ADMIN_PATH = '/' + os.getenv('ADMIN_PATH', '/admintahsin').strip().strip('/')

def conn():
    c=sqlite3.connect(DB); c.row_factory=sqlite3.Row; return c
with conn() as c:
    c.executescript('''CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,name TEXT NOT NULL,phone TEXT UNIQUE NOT NULL,pin_hash TEXT NOT NULL,role TEXT NOT NULL DEFAULT 'customer',created_at TEXT NOT NULL,last_login_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS requests(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,type TEXT NOT NULL,title TEXT NOT NULL,phone TEXT NOT NULL,fields TEXT NOT NULL,documents TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'Pending',created_at TEXT NOT NULL,updated_at TEXT NOT NULL); CREATE INDEX IF NOT EXISTS idx_req_user ON requests(user_id,created_at DESC);''')

def now(): return __import__('datetime').datetime.now(__import__('datetime').timezone.utc).isoformat()
def pin_hash(pin): return hashlib.sha256(pin.encode()).hexdigest()
def token(payload):
    raw=json.dumps({**payload,'exp':int(time.time())+86400},separators=(',',':')).encode(); body=base64.urlsafe_b64encode(raw).decode().rstrip('='); sig=hmac.new(JWT_SECRET.encode(),body.encode(),hashlib.sha256).hexdigest(); return body+'.'+sig
def current(req: Request):
    value=req.headers.get('authorization','');
    if not value.startswith('Bearer '): raise HTTPException(401,'লগইন প্রয়োজন')
    try:
        body,sig=value[7:].split('.',1); expected=hmac.new(JWT_SECRET.encode(),body.encode(),hashlib.sha256).hexdigest(); data=json.loads(base64.urlsafe_b64decode(body+'='*(-len(body)%4)))
        if not hmac.compare_digest(sig,expected) or data['exp']<time.time(): raise ValueError()
        return data
    except Exception: raise HTTPException(401,'অবৈধ বা মেয়াদোত্তীর্ণ token')
def admin(req: Request):
    user=current(req)
    if user.get('role')!='admin': raise HTTPException(403,'Administrator access required')
    return user
class Register(BaseModel): name:str; phone:str; pin:str
class Login(BaseModel): phone:str; pin:str
class AdminLogin(BaseModel): password:str
class RequestBody(BaseModel): type:str; title:str; fields:dict[str,Any]={}; documents:list[Any]=[]
class PublicRequestBody(BaseModel): type:str; title:str; phone:str=''; fields:dict[str,Any]={}; documents:list[Any]=[]
class StatusBody(BaseModel): status:str
TELEGRAM_BOT_TOKEN = os.getenv('TELEGRAM_BOT_TOKEN', '').strip()
TELEGRAM_CHAT_ID = os.getenv('TELEGRAM_CHAT_ID', '').strip()
def notify_telegram(text):
    if not TELEGRAM_BOT_TOKEN or not TELEGRAM_CHAT_ID: return
    def send():
        try:
            url=f'https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/sendMessage'
            body=urllib.parse.urlencode({'chat_id':TELEGRAM_CHAT_ID,'text':text}).encode()
            urllib.request.urlopen(urllib.request.Request(url,data=body,method='POST'),timeout=8).read()
        except Exception: pass
    threading.Thread(target=send,daemon=True).start()
app=FastAPI(title='Sheba Point API',version='1.0.0')
app.add_middleware(CORSMiddleware,allow_origins=['*'],allow_methods=['*'],allow_headers=['*'])
@app.get('/')
def root(): return FileResponse(PORTAL/'customer'/'index.html')
@app.get('/dashboard.html')
def root_dashboard_redirect_early(): return RedirectResponse('/admin/dashboard.html', status_code=307)
@app.get('/{page}.html')
def legacy_customer_page(page:str):
    """Serve old root-relative customer links without returning 404."""
    target = PORTAL/'customer'/f'{page}.html'
    return FileResponse(target) if target.is_file() else FileResponse(PORTAL/'customer'/'index.html')
@app.get('/customer')
def customer_root(): return FileResponse(PORTAL/'customer'/'index.html')
@app.get('/customer/{path:path}')
def customer_files(path:str): return FileResponse(PORTAL/'customer'/path) if (PORTAL/'customer'/path).is_file() else FileResponse(PORTAL/'customer'/'index.html')
@app.get('/pages/{path:path}')
def legacy_customer_pages(path:str):
    # Older links use /pages/login.html, while login.html lives at customer root.
    target = PORTAL/'customer'/path if path in {'login.html','register.html','dashboard.html','services.html','my-requests.html','request-success.html','request-detail.html'} else PORTAL/'customer'/'pages'/path
    return FileResponse(target) if target.is_file() else FileResponse(PORTAL/'customer'/'index.html')
@app.get('/health')
def health(): return {'ok':True,'service':'shebapoint-api','database':'sqlite'}
@app.get('/portal/shared/server.js')
def stale_portal_shared_redirect(): return RedirectResponse('/shared/server.js', status_code=301)
@app.get('/api/admin-path')
def admin_path_config(): return {'path':ADMIN_PATH}
@app.get('/api/services')
def services(): return {'services':[]}
@app.post('/api/auth/register')
def register(data:Register):
    phone=data.phone.replace(' ','').replace('-','')
    if len(data.name.strip())<2 or not phone.isdigit() or len(phone)!=11 or not phone.startswith('01') or len(data.pin)!=4 or not data.pin.isdigit(): raise HTTPException(400,'নাম, সঠিক মোবাইল নম্বর ও ৪ সংখ্যার PIN দিন')
    uid=secrets.token_hex(16); t=now()
    try:
        with conn() as c: c.execute('INSERT INTO users VALUES(?,?,?,?,?,?,?)',(uid,data.name.strip(),phone,pin_hash(data.pin),'customer',t,t))
    except sqlite3.IntegrityError: raise HTTPException(409,'এই নম্বর দিয়ে ইতিমধ্যে অ্যাকাউন্ট আছে')
    return {'token':token({'id':uid,'name':data.name.strip(),'phone':phone,'role':'customer'}),'user':{'id':uid,'name':data.name.strip(),'phone':phone,'role':'customer'}}
@app.post('/api/auth/login')
def login(data:Login):
    with conn() as c: row=c.execute('SELECT * FROM users WHERE phone=?',(data.phone.replace(' ','').replace('-',''),)).fetchone()
    if not row or not hmac.compare_digest(row['pin_hash'],pin_hash(data.pin)): raise HTTPException(401,'মোবাইল নম্বর বা PIN সঠিক নয়')
    with conn() as c:c.execute('UPDATE users SET last_login_at=? WHERE id=?',(now(),row['id']))
    return {'token':token({'id':row['id'],'name':row['name'],'phone':row['phone'],'role':row['role']}),'user':{'id':row['id'],'name':row['name'],'phone':row['phone'],'role':row['role']}}
@app.post('/api/auth/admin-login')
def admin_login(data:AdminLogin):
    if not ADMIN_PASSWORD or not hmac.compare_digest(data.password,ADMIN_PASSWORD): raise HTTPException(401,'অ্যাডমিন পাসওয়ার্ড সঠিক নয়')
    return {'token':token({'id':'admin','name':'Administrator','phone':'','role':'admin'}),'user':{'id':'admin','name':'Administrator','phone':'','role':'admin'}}
@app.get('/api/requests')
def my_requests(req:Request):
    u=current(req)
    with conn() as c: rows=c.execute('SELECT * FROM requests WHERE user_id=? ORDER BY created_at DESC',(u['id'],)).fetchall()
    return {'requests':[dict(r,fields=json.loads(r['fields']),documents=json.loads(r['documents']),createdAt=r['created_at'],updatedAt=r['updated_at']) for r in rows]}
@app.post('/api/requests',status_code=201)
def create_request(data:RequestBody,req:Request):
    u=current(req); rid='SP-'+secrets.token_hex(4).upper(); t=now()
    with conn() as c:c.execute('INSERT INTO requests VALUES(?,?,?,?,?,?,?,?,?,?)',(rid,u['id'],data.type,data.title,u.get('phone',''),json.dumps(data.fields,ensure_ascii=False),json.dumps(data.documents,ensure_ascii=False),'Pending',t,t))
    notify_telegram(f'নতুন আবেদন এসেছে\nID: {rid}\nসেবা: {data.title}\nমোবাইল: {u.get("phone", "")}')
    return {'id':rid,'status':'Pending'}
@app.post('/api/public/requests',status_code=201)
def public_request(data:PublicRequestBody):
    rid='SP-'+secrets.token_hex(4).upper(); t=now(); phone=data.phone or str(data.fields.get('mobile') or data.fields.get('phone') or '')
    with conn() as c:
        uid='public-'+secrets.token_hex(8)
        c.execute('INSERT OR IGNORE INTO users VALUES(?,?,?,?,?,?,?)',(uid,'Guest',phone or uid,'', 'customer',t,t))
        c.execute('INSERT INTO requests VALUES(?,?,?,?,?,?,?,?,?,?)',(rid,uid,data.type,data.title,phone,json.dumps(data.fields,ensure_ascii=False),json.dumps(data.documents,ensure_ascii=False),'Pending',t,t))
    notify_telegram(f'নতুন আবেদন এসেছে\nID: {rid}\nসেবা: {data.title}\nমোবাইল: {phone or "দেওয়া হয়নি"}')
    return {'id':rid,'status':'Pending'}
@app.get('/api/admin/stats')
def admin_stats(req:Request):
    admin(req)
    with conn() as c:
        users=c.execute("SELECT COUNT(*) FROM users WHERE role='customer'").fetchone()[0]
        requests=c.execute('SELECT status,COUNT(*) FROM requests GROUP BY status').fetchall()
    counts={r[0]:r[1] for r in requests}
    return {'users':users,'requests':sum(counts.values()),'pending':counts.get('Pending',0),'review':counts.get('In Review',0),'completed':counts.get('Completed',0)}
@app.get('/api/admin/requests')
def all_requests(req:Request):
    admin(req)
    with conn() as c: rows=c.execute('SELECT * FROM requests ORDER BY created_at DESC').fetchall()
    return {'requests':[dict(r,fields=json.loads(r['fields']),documents=json.loads(r['documents']),createdAt=r['created_at'],updatedAt=r['updated_at']) for r in rows]}
@app.patch('/api/admin/requests/{rid}/status')
def update_status(rid:str,data:StatusBody,req:Request):
    admin(req)
    if data.status not in {'Pending','In Review','Completed','Rejected','Cancelled'}: raise HTTPException(400,'অবৈধ status')
    with conn() as c: result=c.execute('UPDATE requests SET status=?,updated_at=? WHERE id=?',(data.status,now(),rid))
    if not result.rowcount: raise HTTPException(404,'আবেদন পাওয়া যায়নি')
    return {'ok':True,'status':data.status}
@app.get(ADMIN_PATH)
def admin_entry(): return FileResponse(PORTAL/'admin'/'index.html')
@app.get(ADMIN_PATH+'/{path:path}')
def admin_files(path:str): return FileResponse(PORTAL/'admin'/path) if (PORTAL/'admin'/path).is_file() else FileResponse(PORTAL/'admin'/'index.html')
# Root assets are served from customer/admin/shared folders. Portal compatibility is intentionally removed.
app.mount('/assets',StaticFiles(directory=PORTAL/'customer'/'assets'),name='customer-assets')
app.mount('/admin-assets',StaticFiles(directory=PORTAL/'admin'/'assets'),name='admin-assets')
app.mount('/shared',StaticFiles(directory=PORTAL/'shared'),name='shared-assets')
