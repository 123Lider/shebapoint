const API = window.SHEBA_API_URL || '/api';
const state = { user: JSON.parse(localStorage.getItem('sp_user') || 'null') };
const emit = () => window.dispatchEvent(new CustomEvent('sp-auth-changed', { detail: state.user }));
const auth = { get currentUser(){ return state.user; }, onAuthStateChanged(cb){ cb(state.user); const fn=e=>cb(e.detail); window.addEventListener('sp-auth-changed',fn); return ()=>window.removeEventListener('sp-auth-changed',fn); }, signOut(){ state.user=null; localStorage.removeItem('sp_token'); localStorage.removeItem('sp_user'); emit(); return Promise.resolve(); } };
async function api(path, options={}) { const headers={ 'content-type':'application/json', ...(options.headers||{}) }; const token=localStorage.getItem('sp_token'); if(token) headers.authorization=`Bearer ${token}`; const response=await fetch(API+path,{...options,headers}); const data=await response.json().catch(()=>({})); if(!response.ok) throw new Error(data.error||'সার্ভারে অনুরোধ ব্যর্থ হয়েছে'); return data; }
async function saveAuth(data){ state.user=data.user; localStorage.setItem('sp_token',data.token); localStorage.setItem('sp_user',JSON.stringify(data.user)); emit(); return data.user; }
const ServerData = { auth, async register(name,phone,pin){return saveAuth(await api('/auth/register',{method:'POST',body:JSON.stringify({name,phone,pin})}))}, async login(phone,pin){return saveAuth(await api('/auth/login',{method:'POST',body:JSON.stringify({phone,pin})}))}, async adminLogin(password){return saveAuth(await api('/auth/admin-login',{method:'POST',body:JSON.stringify({password})}))}, async getAdminStats(){return api('/admin/stats')}, async getAdminRequests(){return (await api('/admin/requests')).requests}, async createRequest(request){if(!state.user)throw new Error('অনুগ্রহ করে লগইন করুন।');return (await api('/requests',{method:'POST',body:JSON.stringify(request)})).id}, watchMyRequests(callback,error){let stopped=false;const poll=async()=>{try{if(!stopped)callback((await api('/requests')).requests)}catch(e){if(error)error(e)}if(!stopped)setTimeout(poll,5000)};poll();return()=>{stopped=true}}, signOut:()=>auth.signOut()};
window.ServerData = ServerData;
window.FirebaseData = ServerData;
window.api = api;

// Backwards-compatible alias for pages that have not yet been renamed internally.

