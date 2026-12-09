import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MapContainer, TileLayer, CircleMarker, Popup } from 'react-leaflet';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from 'recharts';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  Sprout, LayoutDashboard, Map, Trees, CalendarDays, ClipboardList, FileBarChart,
  Settings, LogOut, Bell, Search, Plus, Menu, X, Leaf, Users, CheckCircle2,
  AlertTriangle, TreePine, Droplets, Camera, Download, Filter, Pencil, Trash2,
  ChevronRight, Clock, MapPin, ShieldCheck, Sparkles, CircleHelp, Eye, Save
} from 'lucide-react';
import { initialTrees, initialVisits, initialSchedules, users } from './data';
import { supabase, isSupabaseConfigured } from './supabase';
import * as api from './api';

const KEY='greencampus_v1';
const emptyDb={trees:[],visits:[],schedules:[]};
const today=()=>new Date().toISOString().slice(0,10);
const uid=()=>Math.random().toString(36).slice(2,10);
const load=()=>{try{return JSON.parse(localStorage.getItem(KEY))||null}catch{return null}};
const save=(d)=>localStorage.setItem(KEY,JSON.stringify(d));
const statusClass=(s)=>s==='Healthy'?'good':s==='Needs attention'?'warn':'bad';
const canManage=(role)=>role==='Faculty Coordinator';
const canRecord=(role)=>role!=='Viewer';
const dateLabel=(d)=>d?new Date(d+'T00:00:00').toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'}):'—';

function App(){
  const [db,setDb]=useState(()=>isSupabaseConfigured?emptyDb:(load()||{trees:initialTrees,visits:initialVisits,schedules:initialSchedules}));
  const [user,setUser]=useState(()=>{if(isSupabaseConfigured)return null;try{return JSON.parse(sessionStorage.getItem('gc_user'))}catch{return null}});
  const [authLoading,setAuthLoading]=useState(isSupabaseConfigured);
  const loadedUserId=useRef(null);
  const [page,setPage]=useState('Dashboard');
  const [selected,setSelected]=useState(null);
  const [query,setQuery]=useState('');
  const [filter,setFilter]=useState('All');
  const [sidebarOpen,setSidebarOpen]=useState(false);
  const [toast,setToast]=useState('');
  const [modal,setModal]=useState('');
  const [editing,setEditing]=useState(null);
  useEffect(()=>{if(!isSupabaseConfigured)save(db)},[db]);
  useEffect(()=>{if(toast){const t=setTimeout(()=>setToast(''),3000);return()=>clearTimeout(t)}},[toast]);
  useEffect(()=>{
    if(!isSupabaseConfigured)return;
    let active=true;
    const hydrate=async(session)=>{
      if(!session){loadedUserId.current=null;setUser(null);setDb(emptyDb);setAuthLoading(false);return}
      if(loadedUserId.current===session.user.id){setAuthLoading(false);return} // token refresh / tab refocus: nothing to reload
      
      try{
        const [profile,data]=await Promise.all([api.getProfile(session.user),api.fetchAll()]);
        if(!active)return;
        setUser(profile);setDb(data);loadedUserId.current=session.user.id;
      }catch(e){
        console.error(e);loadedUserId.current=null;setToast(api.errorMessage(e));
      }finally{if(active)setAuthLoading(false)}
    };
    supabase.auth.getSession().then(({data})=>hydrate(data.session));
    // Don't await Supabase calls directly inside this callback (can deadlock) - defer with setTimeout.
    const {data:sub}=supabase.auth.onAuthStateChange((_event,session)=>{setTimeout(()=>hydrate(session),0)});
    return()=>{active=false;loadedUserId.current=null;sub.subscription.unsubscribe()};
  },[]);
  const notify=(m)=>setToast(m);
  const logout=()=>{if(isSupabaseConfigured){api.signOut()}else{sessionStorage.removeItem('gc_user');setUser(null)}setPage('Dashboard')};
  const nav=[
    {name:'Dashboard',icon:LayoutDashboard},{name:'Tree Map & List',icon:Map},
    {name:'Add Tree',icon:Plus},{name:'Care Schedule',icon:CalendarDays},
    {name:'Reports & Analytics',icon:FileBarChart},{name:'AI Care Assistant',icon:Sparkles}
  ];
  if(authLoading) return <div style={{minHeight:'100vh',display:'grid',placeItems:'center',color:'#173f2b',fontWeight:600}}>Loading GreenCampus…</div>;
  if(!user) return <Login onLogin={u=>{setUser(u);sessionStorage.setItem('gc_user',JSON.stringify(u))}}/>;
  const treeName=id=>db.trees.find(t=>t.id===id)?.tag||'Unknown tree';
  const openTree=t=>{setSelected(t);setPage('Tree Details')};
  // Runs a Supabase call; on failure shows a toast and returns null.
  const run=async(fn)=>{try{return await fn()}catch(e){console.error(e);notify(api.errorMessage(e));return null}};
  const addTree=async tree=>{
    if(db.trees.some(t=>t.tag.toLowerCase()===tree.tag.toLowerCase())){notify('Tree tag already exists. Please enter a unique tag.');return false}
    let created;
    if(isSupabaseConfigured){created=await run(()=>api.createTree(tree,user));if(!created)return false}
    else{const {photoFile,...rest}=tree;created={...rest,id:uid(),createdAt:today()}}
    setDb(d=>({...d,trees:[created,...d.trees]}));notify('Tree registered successfully.');setPage('Tree Map & List');return true};
  const updateTree=async tree=>{
    let saved={...tree};delete saved.photoFile;
    if(isSupabaseConfigured){saved=await run(()=>api.updateTree(tree));if(!saved)return false}
    setDb(d=>({...d,trees:d.trees.map(t=>t.id===saved.id?saved:t),schedules:saved.status==='Dead'?d.schedules.map(x=>x.treeId===saved.id&&x.status==='Pending'?{...x,status:'Cancelled'}:x):d.schedules}));setSelected(saved);notify('Tree details updated.');return true};
  const addVisit=async v=>{
    let visit={...v,id:uid(),person:user.name};
    if(isSupabaseConfigured){visit=await run(()=>api.createVisit(v,user));if(!visit)return false}
    setDb(d=>({...d,visits:[visit,...d.visits]}));notify('Care visit recorded.');return true};
  const addSchedule=async sc=>{
    let task={...sc,id:uid(),status:'Pending'};
    if(isSupabaseConfigured){task=await run(()=>api.createSchedule(sc));if(!task)return false}
    setDb(d=>({...d,schedules:[task,...d.schedules]}));notify('Care task scheduled.');return true};
  const completeSchedule=async id=>{
    if(isSupabaseConfigured&&!(await run(()=>api.completeSchedule(id))))return;
    setDb(d=>({...d,schedules:d.schedules.map(x=>x.id===id?{...x,status:'Completed'}:x)}));notify('Task marked completed.')};
  const deleteSchedule=async id=>{
    if(isSupabaseConfigured&&!(await run(()=>api.deleteSchedule(id))))return;
    setDb(d=>({...d,schedules:d.schedules.filter(x=>x.id!==id)}));notify('Schedule deleted.')};
  const removeTree=async id=>{
    if(!canManage(user.role))return;
    if(isSupabaseConfigured){const tree=db.trees.find(t=>t.id===id);if(!(await run(()=>api.deleteTree(tree))))return}
    setDb(d=>({...d,trees:d.trees.filter(t=>t.id!==id),visits:d.visits.filter(v=>v.treeId!==id),schedules:d.schedules.filter(x=>x.treeId!==id)}));setSelected(null);setPage('Tree Map & List');notify('Tree record deleted.')};
  const exportCSV=()=>{const rows=[['Tag','Species','Location','Planted on','Status'],...db.trees.map(t=>[t.tag,t.species,t.location,t.plantedOn,t.status])];const csv=rows.map(r=>r.map(x=>'"'+String(x??'').replaceAll('"','""')+'"').join(',')).join('\n');download('greencampus-tree-register.csv',csv,'text/csv');};
  const exportPDF=()=>{const doc=new jsPDF();doc.setFontSize(18);doc.text('GreenCampus – Tree Register Report',14,18);doc.setFontSize(10);doc.text('Generated: '+dateLabel(today()),14,25);autoTable(doc,{startY:32,head:[['Tag','Species','Location','Planted','Status']],body:db.trees.map(t=>[t.tag,t.species,t.location,t.plantedOn,t.status]),styles:{fontSize:8}});doc.save('greencampus-report.pdf')};
  const common={db,user,notify,setPage,openTree,addTree,updateTree,addVisit,addSchedule,completeSchedule,deleteSchedule,removeTree,exportCSV,exportPDF,selected,setSelected};
  return <div className="app-shell">
    <aside className={`sidebar ${sidebarOpen?'open':''}`}>
      <div className="brand"><div className="brand-mark"><Sprout size={23}/></div><div><b>GreenCampus</b><small>Tree Management</small></div><button className="mobile-close" onClick={()=>setSidebarOpen(false)}><X/></button></div>
      <div className="workspace-label">WORKSPACE</div>
      <nav>{nav.map(n=><button key={n.name} className={`nav-item ${page===n.name?'active':''}`} onClick={()=>{setPage(n.name);setSelected(null);setSidebarOpen(false)}}><n.icon size={18}/><span>{n.name}</span>{n.name==='Care Schedule'&&db.schedules.filter(s=>s.status==='Pending').length>0&&<i className="nav-count">{db.schedules.filter(s=>s.status==='Pending').length}</i>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="help-card"><div className="help-icon"><Leaf size={18}/></div><b>Growing greener, together.</b><p>Every tree record helps the campus thrive.</p></div><div className="user-mini"><div className="avatar">{user.name.split(' ').map(x=>x[0]).slice(0,2).join('')}</div><div className="user-meta"><b>{user.name}</b><small>{user.role}</small></div><button title="Log out" onClick={logout}><LogOut size={17}/></button></div></div>
    </aside>
    {sidebarOpen&&<div className="scrim" onClick={()=>setSidebarOpen(false)}/>}
    <main className="main-area">
      <header className="topbar"><button className="mobile-menu" onClick={()=>setSidebarOpen(true)}><Menu/></button><div className="breadcrumb">Campus Operations <ChevronRight size={14}/> <b>{page}</b></div><div className="top-actions"><span className="date-chip"><CalendarDays size={15}/>{dateLabel(today())}</span><button className="icon-btn" title="Notifications" onClick={()=>{setPage('Care Schedule');notify('Showing your care schedule and pending tasks.')}}><Bell size={18}/>{db.schedules.some(s=>s.status==='Pending')&&<i/>}</button><div className="top-avatar">{user.name.split(' ').map(x=>x[0]).slice(0,2).join('')}</div></div></header>
      <div className="page-content">
        {page==='Dashboard'&&<Dashboard {...common}/>}
        {page==='Tree Map & List'&&<TreeList {...common} query={query} setQuery={setQuery} filter={filter} setFilter={setFilter}/>}
        {page==='Add Tree'&&<TreeForm onSave={addTree} onCancel={()=>setPage('Tree Map & List')}/>}
        {page==='Tree Details'&&selected&&<TreeDetails {...common} tree={selected}/>}
        {page==='Care Schedule'&&<SchedulePage {...common}/>}
        {page==='Reports & Analytics'&&<Reports {...common}/>}
        {page==='AI Care Assistant'&&<AIHelper db={db}/>}
        {page==='Tree Details'&&!selected&&<Empty title="No tree selected" text="Choose a tree from the tree list to view its details." action={()=>setPage('Tree Map & List')}/>}
      </div>
      <footer className="footer"><span>© 2026 GreenCampus</span><span>Campus sustainability management <Leaf size={13}/></span></footer>
    </main>
    {toast&&<div className="toast"><CheckCircle2 size={18}/>{toast}</div>}
  </div>
}

function Login({onLogin}){
  const [email,setEmail]=useState(isSupabaseConfigured?'':'faculty@campus.demo'),[password,setPassword]=useState(isSupabaseConfigured?'':'demo123'),[error,setError]=useState('');
  const [mode,setMode]=useState('signin'),[fullName,setFullName]=useState(''),[busy,setBusy]=useState(false),[info,setInfo]=useState('');
  const signup=isSupabaseConfigured&&mode==='signup';
  const submit=async e=>{
    e.preventDefault();setError('');setInfo('');
    if(!isSupabaseConfigured){const u=users.find(x=>x.email===email&&x.password===password);if(u)onLogin({name:u.name,email:u.email,role:u.role});else setError('Email or password is incorrect.');return}
    setBusy(true);
    try{
      if(signup){const data=await api.signUp(email.trim(),password,fullName.trim());if(!data.session)setInfo('Account created. Check your email to confirm your address, then sign in.')}
      else await api.signIn(email.trim(),password); // the auth listener in App loads the session
    }catch(err){setError(err.message||'Could not sign in.')}
    finally{setBusy(false)}
  };
  return <div className="login-screen"><div className="login-visual"><div className="login-brand"><div className="brand-mark"><Sprout/></div><b>GreenCampus</b></div><div className="login-copy"><span className="eyebrow light">CAMPUS SUSTAINABILITY PLATFORM</span><h1>Every tree has a story.<br/><em>Let's help it grow.</em></h1><p>A shared space to register, monitor and care for the green life across your campus.</p><div className="login-stats"><div><b>01</b><span>Tree register</span></div><div><b>02</b><span>Care tracking</span></div><div><b>03</b><span>Impact reports</span></div></div></div><div className="login-bottom">A greener campus starts with better care.</div></div><div className="login-form-wrap"><form className="login-card" onSubmit={submit}><div className="login-leaf"><Sprout size={25}/></div><span className="eyebrow">WELCOME BACK</span><h2>{signup?'Create your account':'Sign in to GreenCampus'}</h2><p className="muted">{isSupabaseConfigured?(signup?'New accounts start as Volunteers; a coordinator can change your role.':'Sign in with your campus account.'):'Use a demo account to explore the platform.'}</p>{signup&&<><label>Full name</label><input value={fullName} onChange={e=>setFullName(e.target.value)} required/></>}<label>Email address</label><input type="email" value={email} onChange={e=>setEmail(e.target.value)} required/><label>Password</label><input type="password" value={password} onChange={e=>setPassword(e.target.value)} minLength={signup?6:undefined} required/><button className="btn primary full" disabled={busy}>{busy?'Please wait…':signup?'Create account':'Sign in'} <ChevronRight size={17}/></button>{error&&<p className="error-text">{error}</p>}{info&&<p className="muted">{info}</p>}{isSupabaseConfigured&&<button type="button" className="text-btn" onClick={()=>{setMode(signup?'signin':'signup');setError('');setInfo('')}}>{signup?'Already have an account? Sign in':'New here? Create an account'}</button>}{!isSupabaseConfigured&&<div className="demo-box"><b>Demo accounts</b><button type="button" onClick={()=>{setEmail('faculty@campus.demo');setPassword('demo123')}}>Faculty coordinator</button><button type="button" onClick={()=>{setEmail('gardener@campus.demo');setPassword('demo123')}}>Gardener</button><button type="button" onClick={()=>{setEmail('volunteer@campus.demo');setPassword('demo123')}}>Volunteer</button><small>Password for all accounts: <b>demo123</b></small></div>}{!isSupabaseConfigured&&<small className="demo-warning">Demo authentication only. Do not use real passwords.</small>}</form></div></div>
}

function PageHeading({eyebrow,title,desc,action}){return <div className="page-heading"><div><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{desc}</p></div>{action}</div>}
function StatCard({label,value,sub,icon:Icon,tone='green'}){return <div className="stat-card"><div className={`stat-icon ${tone}`}><Icon size={20}/></div><div className="stat-label">{label}</div><div className="stat-value">{value}</div><div className="stat-sub">{sub}</div></div>}
function Dashboard({db,user,setPage,openTree}) {
  const healthy=db.trees.filter(t=>t.status==='Healthy').length,attention=db.trees.filter(t=>t.status==='Needs attention').length,dead=db.trees.filter(t=>t.status==='Dead').length;
  const survival=db.trees.length?Math.round((healthy+attention)/db.trees.length*100):0;
  const pending=db.schedules.filter(s=>s.status==='Pending').length;
  const chart=[{name:'Healthy',value:healthy,fill:'#2f8a5b'},{name:'Attention',value:attention,fill:'#e4a642'},{name:'Dead',value:dead,fill:'#d66b64'}];
  const activity=db.visits.slice(0,5);
  return <><PageHeading eyebrow="OVERVIEW" title={`Good day, ${user.name.split(' ')[0]}`} desc="Here's what's happening across your campus green spaces." action={<button className="btn primary" onClick={()=>setPage('Add Tree')}><Plus size={17}/> Register a tree</button>}/>
    <div className="stat-grid"><StatCard label="Total trees" value={db.trees.length} sub="Registered on campus" icon={Trees}/><StatCard label="Healthy trees" value={healthy} sub={`${db.trees.length?Math.round(healthy/db.trees.length*100):0}% of registered trees`} icon={TreePine}/><StatCard label="Need attention" value={attention} sub="Follow-up recommended" icon={AlertTriangle} tone="amber"/><StatCard label="Pending care tasks" value={pending} sub="Awaiting completion" icon={CalendarDays} tone="blue"/></div>
    <div className="dashboard-grid"><section className="panel chart-panel"><div className="panel-head"><div><h3>Tree health overview</h3><p>Current survival and health distribution</p></div><span className="soft-tag"><Leaf size={13}/> {survival}% alive</span></div><div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={chart} dataKey="value" nameKey="name" innerRadius={65} outerRadius={93} paddingAngle={4}>{chart.map((d,i)=><Cell key={i} fill={d.fill}/>)}</Pie><Tooltip/><Legend verticalAlign="bottom" height={32}/></PieChart></ResponsiveContainer><div className="chart-center"><b>{db.trees.length}</b><span>Total trees</span></div></div><div className="health-legend">{chart.map(c=><div key={c.name}><i style={{background:c.fill}}/><span>{c.name}</span><b>{c.value}</b></div>)}</div></section>
      <section className="panel"><div className="panel-head"><div><h3>Care tasks</h3><p>Upcoming maintenance activities</p></div><button className="text-btn" onClick={()=>setPage('Care Schedule')}>View all <ChevronRight size={14}/></button></div><div className="task-list">{db.schedules.filter(s=>s.status==='Pending').slice(0,4).map(s=><div className="task-row" key={s.id}><div className="task-date"><b>{new Date(s.dueDate+'T00:00:00').getDate()}</b><small>{new Date(s.dueDate+'T00:00:00').toLocaleDateString('en',{month:'short'})}</small></div><div className="task-info"><b>{s.action}</b><span>{treeNameSafe(db,s.treeId)} · {s.assignedTo}</span></div><span className="dot-status pending">Pending</span></div>)}{!pending&&<EmptyInline text="No pending care tasks. Great work!"/>}</div></section>
      <section className="panel activity-panel"><div className="panel-head"><div><h3>Recent care activity</h3><p>Latest visits recorded by your team</p></div><button className="text-btn" onClick={()=>setPage('Care Schedule')}>Care schedule <ChevronRight size={14}/></button></div>{activity.length?activity.map(v=><div className="activity-row" key={v.id}><div className="activity-icon"><Droplets size={16}/></div><div className="activity-info"><b>{v.action} · {treeNameSafe(db,v.treeId)}</b><span>{v.person} · {dateLabel(v.date)}</span></div><CheckCircle2 size={17} className="activity-check"/></div>):<EmptyInline text="No care visits recorded yet."/>}</section>
      <section className="panel attention-panel"><div className="panel-head"><div><h3>Needs attention</h3><p>Trees that may need a follow-up</p></div><button className="text-btn" onClick={()=>setPage('Tree Map & List')}>View trees <ChevronRight size={14}/></button></div>{db.trees.filter(t=>t.status!=='Healthy').slice(0,4).map(t=><button className="attention-row" key={t.id} onClick={()=>openTree(t)}><div className={`tree-mini ${statusClass(t.status)}`}><TreePine size={17}/></div><div><b>{t.tag} · {t.species}</b><span>{t.location}</span></div><span className={`status-pill ${statusClass(t.status)}`}>{t.status}</span></button>)}{!db.trees.some(t=>t.status!=='Healthy')&&<EmptyInline text="All trees are marked healthy."/>}</section></div>
  </>;
}
function treeNameSafe(db,id){return db.trees.find(t=>t.id===id)?.tag||'Deleted tree'}
function EmptyInline({text}){return <div className="empty-inline">{text}</div>}
function TreeList({db,openTree,setPage,query,setQuery,filter,setFilter,user}){
  const [view,setView]=useState('list');
  const [mapLayer,setMapLayer]=useState('street');
  const filtered=db.trees.filter(t=>(filter==='All'||t.status===filter)&&[t.tag,t.species,t.location].join(' ').toLowerCase().includes(query.toLowerCase()));
  return <><PageHeading eyebrow="TREE REGISTER" title="Trees across campus" desc="Search, monitor and manage every registered tree." action={canRecord(user.role)&&<button className="btn primary" onClick={()=>setPage('Add Tree')}><Plus size={17}/> Add tree</button>}/><div className="toolbar"><div className="search-box"><Search size={17}/><input placeholder="Search by tag, species or location..." value={query} onChange={e=>setQuery(e.target.value)}/></div><div className="toolbar-right"><div className="select-wrap"><Filter size={15}/><select value={filter} onChange={e=>setFilter(e.target.value)}><option>All</option><option>Healthy</option><option>Needs attention</option><option>Dead</option></select></div><div className="view-toggle"><button className={view==='list'?'chosen':''} onClick={()=>setView('list')}><ClipboardList size={16}/> List</button><button className={view==='map'?'chosen':''} onClick={()=>setView('map')}><Map size={16}/> Map</button></div></div></div>
    {view==='list'?<div className="panel table-panel"><div className="table-scroll"><table><thead><tr><th>TREE</th><th>LOCATION</th><th>PLANTED ON</th><th>HEALTH STATUS</th><th></th></tr></thead><tbody>{filtered.map(t=><tr key={t.id} onClick={()=>openTree(t)} className="click-row"><td><div className="tree-cell"><div className="tree-thumb"><TreePine size={19}/></div><div><b>{t.tag}</b><span>{t.species}</span></div></div></td><td>{t.location}</td><td>{dateLabel(t.plantedOn)}</td><td><span className={`status-pill ${statusClass(t.status)}`}>{t.status}</span></td><td><ChevronRight size={17} className="muted"/></td></tr>)}</tbody></table>{!filtered.length&&<EmptyInline text="No trees match your search."/>}</div><div className="table-foot">Showing {filtered.length} of {db.trees.length} registered trees</div></div>:<div className="map-panel"><div className="live-map-toolbar"><div><b>GLA University · Mathura</b><span>Campus GPS map</span></div><div className="map-layer-toggle"><button className={mapLayer==='street'?'active':''} onClick={()=>setMapLayer('street')}>Street</button><button className={mapLayer==='satellite'?'active':''} onClick={()=>setMapLayer('satellite')}>Satellite</button></div></div><MapContainer center={[27.603106,77.595711]} zoom={17} scrollWheelZoom={true} style={{height:'520px',width:'100%'}}><TileLayer key={mapLayer} attribution={mapLayer==='street'?'&copy; OpenStreetMap contributors':'Tiles &copy; Esri'} url={mapLayer==='street'?'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png':'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'}/><CircleMarker center={[27.603106,77.595711]} radius={12} pathOptions={{color:'#ffffff',weight:3,fillColor:'#236b45',fillOpacity:1}}><Popup><b>GLA University</b><br/>Mathura campus<br/>Campus reference point</Popup></CircleMarker>{filtered.map(t=><CircleMarker key={t.id} center={[Number(t.lat),Number(t.lng)]} radius={9} pathOptions={{color:t.status==='Healthy'?'#238653':t.status==='Dead'?'#d65f58':'#e2a23d',fillColor:t.status==='Healthy'?'#238653':t.status==='Dead'?'#d65f58':'#e2a23d',fillOpacity:.9}}><Popup><b>{t.tag} · {t.species}</b><br/>{t.location}<br/>{t.status}<br/><button onClick={()=>openTree(t)}>Open details</button></Popup></CircleMarker>)}</MapContainer><div className="map-note"><MapPin size={14}/> Map tiles show real-world geography. The green pin marks the GLA campus reference point. Existing tree pins are demo positions—record each tree's actual GPS coordinates on-site before using them as official locations.</div></div>}
  </>;
}
function TreeForm({onSave,onCancel}){
  const [form,setForm]=useState({tag:'',species:'',location:'Academic Block',plantedOn:today(),status:'Healthy',lat:'27.6050',lng:'77.5950',notes:'',photo:''});
  const [error,setError]=useState('');
  const [saving,setSaving]=useState(false);
  const set=(k,v)=>setForm(f=>({...f,[k]:v}));
  const useDeviceGPS=()=>{if(!navigator.geolocation){setError('Location is not supported by this browser.');return}setError('Requesting device location…');navigator.geolocation.getCurrentPosition(pos=>{setForm(f=>({...f,lat:pos.coords.latitude.toFixed(6),lng:pos.coords.longitude.toFixed(6)}));setError('GPS coordinates captured. Check the pin location before saving.')},()=>setError('Could not get location. Allow location permission and try again.'),{enableHighAccuracy:true,timeout:12000,maximumAge:0})};
  const photo=e=>{const file=e.target.files?.[0];if(!file)return;if(file.size>1200000){setError('Please choose an image smaller than 1.2 MB.');return}set('photoFile',file);const r=new FileReader();r.onload=()=>set('photo',r.result);r.readAsDataURL(file)};
  return <><PageHeading eyebrow="TREE REGISTER" title="Register a new tree" desc="Add identification, location and initial health information."/><form className="form-panel" onSubmit={async e=>{e.preventDefault();if(saving)return;if(!form.tag.trim()||!form.species.trim()){setError('Tree tag and species are required.');return}setSaving(true);setError('');const ok=await onSave({...form,tag:form.tag.trim().toUpperCase(),lat:Number(form.lat),lng:Number(form.lng)});setSaving(false);if(!ok)setError('Tree could not be saved. Check that the tag is unique and try again.')}}><div className="form-section"><div><h3>Tree information</h3><p>Basic details used to identify this tree.</p></div><div className="form-grid"><Field label="Unique tree tag *"><input placeholder="e.g. TREE-007" value={form.tag} onChange={e=>set('tag',e.target.value)} required/></Field><Field label="Tree species *"><input placeholder="e.g. Neem" value={form.species} onChange={e=>set('species',e.target.value)} required/></Field><Field label="Campus location"><select value={form.location} onChange={e=>set('location',e.target.value)}>{['Academic Block','Library Area','Administrative Block','Hostel Area','Sports Ground','Parking Area','Other'].map(x=><option>{x}</option>)}</select></Field><Field label="Plantation date"><input type="date" value={form.plantedOn} onChange={e=>set('plantedOn',e.target.value)} required/></Field><Field label="Initial health status"><select value={form.status} onChange={e=>set('status',e.target.value)}><option>Healthy</option><option>Needs attention</option><option>Dead</option></select></Field><Field label="Latitude"><input type="number" step="any" value={form.lat} onChange={e=>set('lat',e.target.value)}/></Field><Field label="Longitude"><input type="number" step="any" value={form.lng} onChange={e=>set('lng',e.target.value)}/></Field><div className="gps-capture"><button type="button" className="btn secondary" onClick={useDeviceGPS}><MapPin size={15}/> Use my current GPS location</button><small>Stand near the tree and allow browser location access to capture its coordinates.</small></div><Field label="Notes" wide><textarea rows="3" placeholder="Any initial observations..." value={form.notes} onChange={e=>set('notes',e.target.value)}/></Field></div></div><div className="form-section"><div><h3>Tree photograph</h3><p>Optional. Add a clear photo for future monitoring.</p></div><label className="upload-box"><Camera size={23}/><b>{form.photo?'Photo selected':'Upload a photograph'}</b><span>JPG or PNG · Maximum 1.2 MB</span><input type="file" accept="image/*" onChange={photo}/>{form.photo&&<img src={form.photo} alt="Tree preview"/>}</label></div>{error&&<p className="error-text">{error}</p>}<div className="form-actions"><button type="button" className="btn secondary" onClick={onCancel}>Cancel</button><button className="btn primary" disabled={saving}><Save size={16}/> {saving?'Saving…':'Save tree'}</button></div></form></>;
}
function Field({label,children,wide}){return <label className={`field ${wide?'wide':''}`}><span>{label}</span>{children}</label>}
function TreeDetails({tree,db,user,setPage,updateTree,addVisit,removeTree,setSelected}){
  const [visitOpen,setVisitOpen]=useState(false),[editOpen,setEditOpen]=useState(false);
  const visits=db.visits.filter(v=>v.treeId===tree.id).sort((a,b)=>b.date.localeCompare(a.date));
  const tasks=db.schedules.filter(s=>s.treeId===tree.id);
  return <><div className="detail-back"><button className="text-btn" onClick={()=>{setSelected(null);setPage('Tree Map & List')}}>← Back to tree register</button></div><div className="detail-hero"><div className="detail-tree-icon"><TreePine size={35}/></div><div className="detail-title"><span className="eyebrow">{tree.tag}</span><h1>{tree.species}</h1><p><MapPin size={15}/>{tree.location} <span>·</span> Planted {dateLabel(tree.plantedOn)}</p></div><span className={`status-pill large ${statusClass(tree.status)}`}>{tree.status}</span><div className="detail-actions">{canRecord(user.role)&&<button className="btn secondary" onClick={()=>setVisitOpen(!visitOpen)}><Plus size={16}/> Record visit</button>}{canManage(user.role)&&<button className="btn secondary" onClick={()=>setEditOpen(!editOpen)}><Pencil size={16}/> Edit</button>}</div></div>
    {editOpen&&<EditTree tree={tree} onSave={async t=>{if(await updateTree(t))setEditOpen(false)}}/>}
    <div className="detail-grid"><section className="panel detail-main"><div className="panel-head"><div><h3>Tree overview</h3><p>Identification and current condition</p></div></div>{tree.photo?<img className="tree-photo" src={tree.photo} alt={tree.species}/>:<div className="photo-placeholder"><TreePine size={42}/><span>Tree photograph not uploaded</span></div>}<div className="info-grid"><div><span>Tree tag</span><b>{tree.tag}</b></div><div><span>Species</span><b>{tree.species}</b></div><div><span>Location</span><b>{tree.location}</b></div><div><span>Plantation date</span><b>{dateLabel(tree.plantedOn)}</b></div><div><span>Coordinates</span><b>{tree.lat}, {tree.lng}</b></div><div><span>Scheduled tasks</span><b>{tasks.length}</b></div></div><div className="notes-box"><b>Observations</b><p>{tree.notes||'No observations added.'}</p></div></section><section className="panel"><div className="panel-head"><div><h3>Care history</h3><p>Dated visits and observations</p></div></div>{visitOpen&&<VisitForm tree={tree} onSave={async v=>{if(await addVisit(v))setVisitOpen(false)}} onCancel={()=>setVisitOpen(false)}/>}<div className="timeline">{visits.map(v=><div className="timeline-item" key={v.id}><div className="timeline-dot"><Droplets size={14}/></div><div><b>{v.action}</b><span>{dateLabel(v.date)} · {v.person}</span><p>{v.note||'No additional notes.'}</p></div></div>)}{!visits.length&&<EmptyInline text="No care visits have been recorded for this tree."/>}</div>{canManage(user.role)&&<button className="danger-text" onClick={()=>{if(confirm('Delete this tree and its related care records?'))removeTree(tree.id)}}><Trash2 size={15}/> Delete tree record</button>}</section></div>
  </>;
}
function EditTree({tree,onSave}){
  const [f,setF]=useState({...tree});
  const [err,setErr]=useState('');
  const pick=e=>{const file=e.target.files?.[0];if(!file)return;if(file.size>1200000){setErr('Please choose an image smaller than 1.2 MB.');return}setErr('');const r=new FileReader();r.onload=()=>setF(x=>({...x,photo:r.result,photoFile:file}));r.readAsDataURL(file)};
  return <form className="inline-edit" onSubmit={e=>{e.preventDefault();onSave({...f,lat:Number(f.lat),lng:Number(f.lng)})}}>
    <Field label="Status"><select value={f.status} onChange={e=>setF({...f,status:e.target.value})}><option>Healthy</option><option>Needs attention</option><option>Dead</option></select></Field>
    <Field label="Location"><input value={f.location} onChange={e=>setF({...f,location:e.target.value})}/></Field>
    <Field label="Notes"><input value={f.notes} onChange={e=>setF({...f,notes:e.target.value})}/></Field>
    <label className="upload-box"><Camera size={23}/><b>{f.photoFile?'New photo selected':tree.photo?'Replace photograph':'Upload a photograph'}</b><span>JPG or PNG · Maximum 1.2 MB</span><input type="file" accept="image/*" onChange={pick}/>{f.photoFile&&<img src={f.photo} alt="Preview"/>}</label>
    {err&&<p className="error-text">{err}</p>}
    <button className="btn primary">Save changes</button>
  </form>
}
function VisitForm({tree,onSave,onCancel}){const [f,setF]=useState({treeId:tree.id,date:today(),action:'Watering',note:''});return <form className="visit-form" onSubmit={e=>{e.preventDefault();onSave(f)}}><Field label="Visit date"><input type="date" value={f.date} onChange={e=>setF({...f,date:e.target.value})}/></Field><Field label="Activity"><select value={f.action} onChange={e=>setF({...f,action:e.target.value})}>{['Watering','Inspection','Pruning','Fertilizing','Pest control','Other'].map(x=><option>{x}</option>)}</select></Field><Field label="Observation"><textarea rows="2" value={f.note} onChange={e=>setF({...f,note:e.target.value})} placeholder="What did you observe?"/></Field><div className="form-actions"><button type="button" className="btn secondary" onClick={onCancel}>Cancel</button><button className="btn primary">Save visit</button></div></form>}
function SchedulePage({db,user,addSchedule,completeSchedule,deleteSchedule,openTree}){const [show,setShow]=useState(false),[filter,setFilter]=useState('All');const list=db.schedules.filter(s=>filter==='All'||s.status===filter).sort((a,b)=>a.dueDate.localeCompare(b.dueDate));return <><PageHeading eyebrow="MAINTENANCE PLANNER" title="Care schedule" desc="Plan maintenance visits and keep campus tree care on track." action={canRecord(user.role)&&<button className="btn primary" onClick={()=>setShow(!show)}><Plus size={17}/> Schedule care</button>}/>{show&&<ScheduleForm db={db} onSave={async x=>{if(await addSchedule(x))setShow(false)}} onCancel={()=>setShow(false)}/>}<div className="schedule-summary"><StatCard label="Total tasks" value={db.schedules.length} sub="All scheduled activities" icon={ClipboardList}/><StatCard label="Pending" value={db.schedules.filter(s=>s.status==='Pending').length} sub="Awaiting completion" icon={Clock} tone="amber"/><StatCard label="Completed" value={db.schedules.filter(s=>s.status==='Completed').length} sub="Care tasks finished" icon={CheckCircle2}/></div><div className="toolbar"><div><h3 className="section-title">Maintenance tasks</h3></div><div className="select-wrap"><Filter size={15}/><select value={filter} onChange={e=>setFilter(e.target.value)}><option>All</option><option>Pending</option><option>Completed</option><option>Cancelled</option></select></div></div><div className="panel schedule-list">{list.map(s=><div className="schedule-row" key={s.id}><div className="schedule-date"><b>{new Date(s.dueDate+'T00:00:00').getDate()}</b><span>{new Date(s.dueDate+'T00:00:00').toLocaleDateString('en',{month:'short'})}</span></div><div className="schedule-details"><b>{s.action}</b><span>{treeNameSafe(db,s.treeId)} · {db.trees.find(t=>t.id===s.treeId)?.species||'Tree removed'}</span><small><Users size={13}/>{s.assignedTo} <span>·</span> <CalendarDays size={13}/>{dateLabel(s.dueDate)}</small>{s.note&&<p>{s.note}</p>}</div><span className={`status-pill ${s.status==='Completed'?'good':s.status==='Cancelled'?'bad':'warn'}`}>{s.status}</span><div className="schedule-actions">{s.status==='Pending'&&canRecord(user.role)&&<button className="btn small primary" onClick={()=>completeSchedule(s.id)}><CheckCircle2 size={14}/> Complete</button>}{canManage(user.role)&&<button className="icon-btn" title="Delete task" onClick={()=>deleteSchedule(s.id)}><Trash2 size={16}/></button>}</div></div>)}{!list.length&&<EmptyInline text="No tasks found for this filter."/>}</div></>}
function ScheduleForm({db,onSave,onCancel}){
  const openTrees=db.trees.filter(t=>t.status!=='Dead'); // dead trees can't be scheduled
  const [f,setF]=useState({treeId:openTrees[0]?.id||'',assignedTo:'Amit Kumar',dueDate:today(),action:'Watering',note:''});
  return <form className="form-panel compact-form" onSubmit={e=>{e.preventDefault();onSave(f)}}>
    <h3>New care task</h3>
    <div className="form-grid">
      <Field label="Tree"><select required value={f.treeId} onChange={e=>setF({...f,treeId:e.target.value})}>{openTrees.map(t=><option key={t.id} value={t.id}>{t.tag} · {t.species}</option>)}</select></Field>
      <Field label="Assigned to"><input value={f.assignedTo} onChange={e=>setF({...f,assignedTo:e.target.value})} required/></Field>
      <Field label="Due date"><input type="date" value={f.dueDate} onChange={e=>setF({...f,dueDate:e.target.value})} required/></Field>
      <Field label="Activity"><select value={f.action} onChange={e=>setF({...f,action:e.target.value})}>{['Watering','Inspection','Pruning','Fertilizing','Pest control','Other'].map(x=><option key={x}>{x}</option>)}</select></Field>
      <Field label="Notes" wide><input value={f.note} onChange={e=>setF({...f,note:e.target.value})}/></Field>
    </div>
    <div className="form-actions"><button type="button" className="btn secondary" onClick={onCancel}>Cancel</button><button className="btn primary">Save task</button></div>
  </form>
}
function Reports({db,exportCSV,exportPDF}){const healthy=db.trees.filter(t=>t.status==='Healthy').length,attention=db.trees.filter(t=>t.status==='Needs attention').length,dead=db.trees.filter(t=>t.status==='Dead').length;const areas=[...new Set(db.trees.map(t=>t.location))].map(a=>({area:a,count:db.trees.filter(t=>t.location===a).length}));const species=[...new Set(db.trees.map(t=>t.species))].map(s=>({species:s,count:db.trees.filter(t=>t.species===s).length}));return <><PageHeading eyebrow="CAMPUS INSIGHTS" title="Reports & analytics" desc="Understand plantation coverage, survival and maintenance progress." action={<div className="button-row"><button className="btn secondary" onClick={exportCSV}><Download size={16}/> Export CSV</button><button className="btn primary" onClick={exportPDF}><Download size={16}/> Download PDF</button></div>}/><div className="stat-grid"><StatCard label="Trees registered" value={db.trees.length} sub="Total campus register" icon={Trees}/><StatCard label="Alive (healthy + attention)" value={healthy+attention} sub={`${db.trees.length?Math.round((healthy+attention)/db.trees.length*100):0}% of total`} icon={Leaf}/><StatCard label="Care visits" value={db.visits.length} sub="Recorded maintenance" icon={ClipboardList}/><StatCard label="Completed tasks" value={db.schedules.filter(s=>s.status==='Completed').length} sub="Scheduled care completed" icon={CheckCircle2}/></div><div className="report-grid"><section className="panel"><div className="panel-head"><div><h3>Tree distribution by area</h3><p>Registered trees in each campus zone</p></div></div><div className="report-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={areas} margin={{left:-20,bottom:25}}><XAxis dataKey="area" angle={-20} textAnchor="end" interval={0} height={60} tick={{fontSize:10}}/><YAxis allowDecimals={false}/><Tooltip/><Bar dataKey="count" fill="#32855b" radius={[5,5,0,0]}/></BarChart></ResponsiveContainer></div></section><section className="panel"><div className="panel-head"><div><h3>Species distribution</h3><p>Number of trees by species</p></div></div><div className="species-list">{species.map(s=><div key={s.species}><div><span>{s.species}</span><b>{s.count}</b></div><div className="progress-track"><i style={{width:(s.count/Math.max(db.trees.length,1)*100)+'%'}}/></div></div>)}</div></section></div><section className="panel report-table"><div className="panel-head"><div><h3>Campus area summary</h3><p>Tree health by location</p></div></div><table><thead><tr><th>AREA</th><th>TOTAL</th><th>HEALTHY</th><th>NEEDS ATTENTION</th><th>DEAD</th></tr></thead><tbody>{areas.map(a=><tr key={a.area}><td><b>{a.area}</b></td><td>{a.count}</td><td>{db.trees.filter(t=>t.location===a.area&&t.status==='Healthy').length}</td><td>{db.trees.filter(t=>t.location===a.area&&t.status==='Needs attention').length}</td><td>{db.trees.filter(t=>t.location===a.area&&t.status==='Dead').length}</td></tr>)}</tbody></table></section></>}
function AIHelper({db}){const [treeId,setTreeId]=useState(db.trees[0]?.id||''),[observation,setObservation]=useState('Leaves appear dry'),[answer,setAnswer]=useState(null);const tree=db.trees.find(t=>t.id===treeId);const generate=()=>{let steps=['Check soil moisture before deciding whether additional watering is needed.','Review the tree’s recent care-visit history for missed or irregular maintenance.','Inspect leaves, stem and nearby soil for visible changes or damage.','Record the observation and schedule a follow-up check.'];if(/dry|wilting|yellow/i.test(observation))steps=['Ask the gardener to check soil moisture and drainage.','Review recent watering records and local weather conditions.','Inspect the plant for visible signs of pests or damage.','Record the findings and arrange a follow-up inspection.'];if(/pest|insect|spot/i.test(observation))steps=['Inspect the affected leaves and nearby plants carefully.','Record where and when the symptoms were first noticed.','Ask a qualified gardener or horticulture professional to assess the issue.','Schedule a follow-up visit and attach photographs.'];setAnswer({steps,tree:tree?.tag,observation});};return <><PageHeading eyebrow="ASSISTIVE TOOL" title="AI Tree Care Assistant" desc="Generate a practical checklist from a tree's status and your observations."/><div className="ai-banner"><div className="ai-spark"><Sparkles size={24}/></div><div><b>Care guidance, made easier</b><p>This project currently uses a clearly labelled rule-based mock assistant. It does not diagnose plant disease.</p></div><span className="mock-label">MOCK AI · DEMO</span></div><div className="ai-layout"><section className="panel ai-form"><h3>Describe the tree</h3><p className="muted">Choose a registered tree and describe what you observed.</p><Field label="Select tree"><select value={treeId} onChange={e=>{setTreeId(e.target.value);setAnswer(null)}}>{db.trees.map(t=><option value={t.id}>{t.tag} · {t.species}</option>)}</select></Field>{tree&&<div className="ai-tree-summary"><div className="tree-mini good"><TreePine/></div><div><b>{tree.species}</b><span>{tree.location} · {tree.status}</span></div></div>}<Field label="Observation"><textarea rows="5" value={observation} onChange={e=>{setObservation(e.target.value);setAnswer(null)}} placeholder="Describe what you noticed..."/></Field><button className="btn primary full" onClick={generate} disabled={!tree}><Sparkles size={16}/> Generate care checklist</button></section><section className="panel ai-result"><div className="panel-head"><div><h3>Suggested next steps</h3><p>Review before assigning any maintenance work.</p></div></div>{answer?<><div className="result-context"><b>{answer.tree}</b><span>Observation: {answer.observation}</span></div><div className="ai-steps">{answer.steps.map((s,i)=><div key={i}><span>{i+1}</span><p>{s}</p></div>)}</div><div className="ai-disclaimer"><ShieldCheck size={16}/> General guidance only. A qualified campus gardener should verify the condition and decide the appropriate care.</div></>:<div className="ai-empty"><Sparkles size={32}/><b>Your care checklist will appear here</b><span>Select a tree and enter an observation to begin.</span></div>}</section></div></>}
function Empty({title,text,action}){return <div className="empty-state"><Trees size={36}/><h3>{title}</h3><p>{text}</p><button className="btn primary" onClick={action}>Browse trees</button></div>}
function download(name,content,type){const blob=new Blob([content],{type});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;a.click();URL.revokeObjectURL(url)}
export default App;