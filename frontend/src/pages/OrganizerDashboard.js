import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { organizerAPI, BASE_URL } from '../services/api';

// Authenticated CSV download — sends JWT token with request
async function downloadCSV(eventId, eventName) {
  const token = localStorage.getItem('token');
  try {
    const res = await fetch(`${BASE_URL}/api/organizer/events/${eventId}/export-csv`, {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    if (!res.ok) { alert('Export failed — try again'); return; }
    const blob = await res.blob();
    const url  = window.URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href     = url;
    a.download = `${(eventName||'event').replace(/\s+/g,'_')}_participants.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  } catch(e) { alert('Export error: ' + e.message); }
}

const TABS = [
  { id:'events',    icon:'📋', label:'My Events' },
  { id:'create',    icon:'➕', label:'Create Event' },
  { id:'parts',     icon:'👥', label:'Participants' },
  { id:'analytics', icon:'📊', label:'Analytics' },
  { id:'announce',  icon:'📢', label:'Announce' },
  { id:'profile',   icon:'👤', label:'Profile' },
];

const CATS = ["Technical","Sports","Cultural","Academic","Workshop","Social","Music","Dance","Drama","Coding","AI/ML","Web Development","Entrepreneurship","Photography"];

function fmt(iso) { if(!iso)return 'TBD'; return new Date(iso).toLocaleString('en-US',{month:'short',day:'numeric',year:'numeric',hour:'2-digit',minute:'2-digit'}); }
const SC = { pending:{bg:'#fef3c7',color:'#92400e',border:'#fcd34d'}, approved:{bg:'#d1fae5',color:'#065f46',border:'#6ee7b7'}, rejected:{bg:'#fee2e2',color:'#991b1b',border:'#fca5a5'} };

function Bar({v,max,color='#0ea5e9'}) {
  const pct=max>0?Math.min(100,(v/max)*100):0;
  return(
    <div style={{display:'flex',alignItems:'center',gap:8}}>
      <div style={{flex:1,height:7,background:'var(--n-100)',borderRadius:999,overflow:'hidden'}}>
        <div style={{width:`${pct}%`,height:'100%',background:color,borderRadius:999,transition:'width .5s'}}/>
      </div>
      <span style={{fontSize:12,fontWeight:700,color,minWidth:28,textAlign:'right'}}>{v}</span>
    </div>
  );
}

export default function OrganizerDashboard() {
  const navigate=useNavigate();
  const [tab,setTab]=useState('events');
  const user=JSON.parse(localStorage.getItem('user')||'{}');
  const [profile,setProfile]=useState(null);
  const [events,setEvents]=useState([]);
  const [loading,setLoading]=useState(false);
  const [msg,setMsg]=useState({type:'',text:''});
  const [selId,setSelId]=useState(null);
  const [parts,setParts]=useState(null);
  const [analytics,setAnalytics]=useState(null);
  const [ann,setAnn]=useState({title:'',message:''});
  const [form,setForm]=useState({name:'',description:'',capacity:50,category:CATS[0],tags:'',location:'',event_date:'',end_time:'',registration_deadline:'',points_reward:10,is_online:false,meeting_link:''});

  const showMsg=(type,text)=>{setMsg({type,text});setTimeout(()=>setMsg({type:'',text:''}),5000);};
  const load=useCallback(async()=>{
    setLoading(true);
    try{const[p,e]=await Promise.all([organizerAPI.getProfile(),organizerAPI.getEvents()]);setProfile(p.data);setEvents(e.data.events||[]);}
    catch{showMsg('error','Failed to load');}finally{setLoading(false);}
  },[]);
  useEffect(()=>{load();},[load]);

  const create=async e=>{
    e.preventDefault();
    try{
      await organizerAPI.createEvent({
        name:form.name, description:form.description, capacity:parseInt(form.capacity),
        category:form.category, tags:form.tags?form.tags.split(',').map(t=>t.trim()).filter(Boolean):[],
        location:form.location||null, event_date:form.event_date||null, end_time:form.end_time||null,
        registration_deadline:form.registration_deadline||null, points_reward:parseInt(form.points_reward),
        is_online:form.is_online, meeting_link:form.meeting_link||null
      });
      showMsg('success','✓ Event submitted for admin approval!');
      setForm({name:'',description:'',capacity:50,category:CATS[0],tags:'',location:'',event_date:'',end_time:'',registration_deadline:'',points_reward:10,is_online:false,meeting_link:''});
      load(); setTab('events');
    }catch(err){showMsg('error',err.response?.data?.detail||'Failed');}
  };

  const loadParts=async ev=>{setSelId(ev.id);setParts(null);setAnalytics(null);setTab('parts');try{const r=await organizerAPI.getParticipants(ev.id);setParts(r.data);}catch{showMsg('error','Failed');}};
  const loadAnalytics=async ev=>{setSelId(ev.id);setAnalytics(null);setTab('analytics');try{const r=await organizerAPI.getAnalytics(ev.id);setAnalytics(r.data);}catch{showMsg('error','Failed');}};
  const sendAnn=async()=>{
    if(!selId||!ann.title||!ann.message){showMsg('error','Select event and fill all fields');return;}
    try{const r=await organizerAPI.sendAnnouncement(selId,ann);showMsg('success',r.data.message);setAnn({title:'',message:''});}
    catch(err){showMsg('error',err.response?.data?.detail||'Failed');}
  };

  const logout=()=>{localStorage.clear();navigate('/');};
  const initials=(profile?.name||user.name||'O').split(' ').map(w=>w[0]).join('').slice(0,2).toUpperCase();

  return(
    <div className="dashboard">
      <aside className="sidebar">
        <div className="sidebar-logo">
          <div className="sidebar-brand"><div className="sidebar-mark" style={{background:'linear-gradient(135deg,#8b5cf6,#6d28d9)'}}>CM</div><span className="sidebar-name">Campus Mind</span></div>
          <div className="sidebar-role">Organizer Portal</div>
        </div>
        <nav className="sidebar-nav">
          {TABS.map(t=><button key={t.id} className={`nav-item${tab===t.id?' active':''}`} onClick={()=>setTab(t.id)}>
            <span className="nav-icon">{t.icon}</span>{t.label}
          </button>)}
        </nav>
        <div className="sidebar-footer">
          <div className="user-tile"><div className="user-av" style={{background:'linear-gradient(135deg,#8b5cf6,#6d28d9)'}}>{initials}</div><div className="user-info"><strong>{profile?.name||user.name}</strong><span>Organizer</span></div></div>
          <button className="logout-btn" onClick={logout}>🚪 Logout</button>
        </div>
      </aside>

      <main className="main-content">
        <div className="topbar">
          <div className="topbar-left"><h1>{TABS.find(t=>t.id===tab)?.label}</h1><p>{profile?.organization}</p></div>
          <div className="topbar-right">
            {msg.text&&<div className={`alert alert-${msg.type==='error'?'error':'success'}`} style={{marginBottom:0,fontSize:12}}>{msg.text}</div>}
            <button className="btn btn-primary btn-sm" onClick={()=>setTab('create')}>➕ New Event</button>
          </div>
        </div>

        <div className="content-area">
          {loading&&<div className="loading"><div className="spinner"/>Loading...</div>}

          {/* MY EVENTS */}
          {tab==='events'&&!loading&&(
            <div>
              <div className="stats-row">
                {[
                  {c:'#0ea5e9',i:'📋',v:events.length,l:'Total Events'},
                  {c:'#22c55e',i:'✅',v:events.filter(e=>e.status==='approved').length,l:'Approved'},
                  {c:'#f59e0b',i:'⏳',v:events.filter(e=>e.status==='pending').length,l:'Pending'},
                  {c:'#8b5cf6',i:'👥',v:events.reduce((a,e)=>a+e.registered_count,0),l:'Registrations'},
                  {c:'#14b8a6',i:'✓',v:events.reduce((a,e)=>a+e.checkin_count,0),l:'Check-ins'},
                  {c:'#f43f5e',i:'⏳',v:events.reduce((a,e)=>a+e.waitlist_count,0),l:'Waitlisted'},
                ].map(s=>(
                  <div className="scard" key={s.l}><div className="scard-accent" style={{background:s.c}}/><div className="icon">{s.i}</div><div className="value">{s.v}</div><div className="label">{s.l}</div></div>
                ))}
              </div>
              {events.length===0
                ?<div className="empty-state"><div className="empty-icon">📋</div><h3>No events yet</h3><button className="btn btn-primary" style={{marginTop:16}} onClick={()=>setTab('create')}>Create your first event</button></div>
                :<div className="tbl-wrapper"><table>
                  <thead><tr><th>Event</th><th>Date</th><th>Registered/Cap</th><th>Check-ins</th><th>Waitlist</th><th>Rating</th><th>Status</th><th>Actions</th></tr></thead>
                  <tbody>
                    {events.map(ev=>(
                      <tr key={ev.id}>
                        <td>
                          <div style={{fontWeight:700,marginBottom:3}}>{ev.name}</div>
                          <div style={{display:'flex',gap:4}}>
                            <span className="badge badge-primary" style={{fontSize:10}}>{ev.category}</span>
                            {ev.is_online&&<span className="badge badge-teal" style={{fontSize:10}}>Online</span>}
                            {ev.is_past&&<span className="badge badge-gray" style={{fontSize:10}}>Past</span>}
                          </div>
                          {ev.rejection_reason&&<div style={{fontSize:11,color:'var(--d-500)',marginTop:2}}>↳ {ev.rejection_reason}</div>}
                        </td>
                        <td style={{fontSize:12,color:'var(--n-400)'}}>{fmt(ev.event_date)}</td>
                        <td>
                          <div style={{fontWeight:700,fontFamily:'var(--font-display)'}}>{ev.registered_count}<span style={{fontWeight:400,color:'var(--n-300)'}}>/{ev.capacity}</span></div>
                          <div className="progress-bar" style={{marginTop:4,width:80}}>
                            <div className="progress-fill" style={{width:`${Math.min(100,(ev.registered_count/ev.capacity)*100)}%`,background:'linear-gradient(90deg,var(--p-400),var(--a-400))'}}/>
                          </div>
                        </td>
                        <td style={{fontWeight:700,color:'var(--a-600)'}}>{ev.checkin_count}</td>
                        <td>{ev.waitlist_count>0?<span className="badge badge-warning">{ev.waitlist_count}</span>:'—'}</td>
                        <td>{ev.average_rating>0?<span>⭐ {ev.average_rating}</span>:'—'}</td>
                        <td>
                          <span style={{display:'inline-block',padding:'4px 10px',borderRadius:999,fontSize:11,fontWeight:700,background:SC[ev.status]?.bg,color:SC[ev.status]?.color,border:`1px solid ${SC[ev.status]?.border}`}}>
                            {ev.status.charAt(0).toUpperCase()+ev.status.slice(1)}
                          </span>
                        </td>
                        <td>
                          {ev.status==='approved'&&(
                            <div style={{display:'flex',gap:5,flexWrap:'wrap'}}>
                              <button className="btn btn-ghost btn-sm" style={{fontSize:11}} onClick={()=>loadParts(ev)}>👥 Parts</button>
                              <button className="btn btn-ghost btn-sm" style={{fontSize:11}} onClick={()=>loadAnalytics(ev)}>📊 Stats</button>
                              <button onClick={()=>downloadCSV(ev.id,ev.name)} className="btn btn-ghost btn-sm" style={{fontSize:11}}>⬇ CSV</button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table></div>}
            </div>
          )}

          {/* CREATE */}
          {tab==='create'&&(
            <div style={{maxWidth:700}}>
              <div className="card" style={{padding:32}}>
                <h2 style={{fontWeight:900,fontSize:22,marginBottom:24,fontFamily:'var(--font-display)'}}>Create New Event</h2>
                <form onSubmit={create}>
                  <div className="form-group"><label className="form-label">Event Name *</label>
                    <input className="form-control" value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="e.g. Tech Hackathon 2025" required minLength={3}/></div>
                  <div className="form-group"><label className="form-label">Description *</label>
                    <textarea className="form-control" rows={4} value={form.description} onChange={e=>setForm({...form,description:e.target.value})} placeholder="What will students experience? What to bring?" required minLength={10}/></div>
                  <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:16}}>
                    <div className="form-group"><label className="form-label">Category</label>
                      <select className="form-control" value={form.category} onChange={e=>setForm({...form,category:e.target.value})}>{CATS.map(c=><option key={c}>{c}</option>)}</select></div>
                    <div className="form-group"><label className="form-label">Capacity</label>
                      <input className="form-control" type="number" min={1} max={5000} value={form.capacity} onChange={e=>setForm({...form,capacity:e.target.value})}/></div>
                    <div className="form-group"><label className="form-label">Start Date & Time</label>
                      <input className="form-control" type="datetime-local" value={form.event_date} onChange={e=>setForm({...form,event_date:e.target.value})}/></div>
                    <div className="form-group"><label className="form-label">End Time</label>
                      <input className="form-control" type="datetime-local" value={form.end_time} onChange={e=>setForm({...form,end_time:e.target.value})}/></div>
                    <div className="form-group"><label className="form-label">Registration Deadline</label>
                      <input className="form-control" type="datetime-local" value={form.registration_deadline} onChange={e=>setForm({...form,registration_deadline:e.target.value})}/></div>
                    <div className="form-group"><label className="form-label">Points Reward</label>
                      <input className="form-control" type="number" min={0} value={form.points_reward} onChange={e=>setForm({...form,points_reward:e.target.value})}/></div>
                  </div>
                  <div className="form-group" style={{display:'flex',alignItems:'center',gap:10}}>
                    <input type="checkbox" id="online" checked={form.is_online} onChange={e=>setForm({...form,is_online:e.target.checked})} style={{width:16,height:16,accentColor:'var(--p-500)',cursor:'pointer'}}/>
                    <label htmlFor="online" style={{fontWeight:600,fontSize:13.5,cursor:'pointer',color:'var(--n-700)'}}>🌐 This is an online event</label>
                  </div>
                  {form.is_online
                    ?<div className="form-group"><label className="form-label">Meeting Link</label>
                      <input className="form-control" value={form.meeting_link} onChange={e=>setForm({...form,meeting_link:e.target.value})} placeholder="https://zoom.us/j/..."/></div>
                    :<div className="form-group"><label className="form-label">Location</label>
                      <input className="form-control" value={form.location} onChange={e=>setForm({...form,location:e.target.value})} placeholder="Auditorium A, Building 3..."/></div>}
                  <div className="form-group"><label className="form-label">Tags (comma-separated)</label>
                    <input className="form-control" value={form.tags} onChange={e=>setForm({...form,tags:e.target.value})} placeholder="AI, Python, Beginner Friendly, Certificate..."/></div>
                  <div className="alert alert-info" style={{marginBottom:20}}>ℹ️ Event will be reviewed by admin before students can see it.</div>
                  <button type="submit" className="btn btn-primary btn-lg" style={{borderRadius:'var(--r)'}}>Submit for Approval →</button>
                </form>
              </div>
            </div>
          )}

          {/* PARTICIPANTS */}
          {tab==='parts'&&(
            <div>
              {!parts
                ?<div className="loading"><div className="spinner"/>Loading participants...</div>
                :<>
                  <div className="stats-row" style={{marginBottom:24}}>
                    {[{c:'#0ea5e9',i:'👥',v:parts.total_registered,l:'Registered'},{c:'#22c55e',i:'✅',v:parts.total_checked_in,l:'Checked In'},{c:'#f59e0b',i:'⏳',v:parts.waitlist_count,l:'Waitlisted'},{c:'#8b5cf6',i:'📊',v:parts.capacity,l:'Capacity'}].map(s=>
                      <div className="scard" key={s.l}><div className="scard-accent" style={{background:s.c}}/><div className="icon">{s.i}</div><div className="value">{s.v}</div><div className="label">{s.l}</div></div>)}
                  </div>
                  <div className="sec-header"><h2>Participants</h2><button onClick={()=>downloadCSV(selId, events.find(e=>e.id===selId)?.name)} className="btn btn-ghost btn-sm" target="_blank" rel="noopener noreferrer">⬇ Export CSV</button></div>
                  <div className="tbl-wrapper" style={{marginBottom:24}}><table>
                    <thead><tr><th>ID</th><th>Name</th><th>Department</th><th>Status</th><th>Check-in Time</th><th>QR Token</th></tr></thead>
                    <tbody>{parts.participants.map((p,i)=>(
                      <tr key={i}>
                        <td><code style={{fontSize:11,fontFamily:'var(--mono)'}}>#{p.student_id}</code></td>
                        <td style={{fontWeight:600}}>{p.name}</td>
                        <td style={{fontSize:12,color:'var(--n-400)'}}>{p.department}</td>
                        <td>{p.interested_only?<span className="badge badge-teal">Interested</span>:p.checked_in?<span className="badge badge-success">✓ Checked In</span>:<span className="badge badge-warning">Registered</span>}</td>
                        <td style={{fontSize:12,color:'var(--n-400)'}}>{p.check_in_time?fmt(p.check_in_time):'—'}</td>
                        <td><code style={{fontSize:10,background:'var(--p-50)',padding:'2px 8px',borderRadius:5,color:'var(--p-600)',fontFamily:'var(--mono)'}}>{p.qr_code||'—'}</code></td>
                      </tr>
                    ))}</tbody>
                  </table></div>
                  {parts.waitlist?.length>0&&(
                    <><div className="sec-header"><h2>Waitlist ({parts.waitlist.length})</h2></div>
                    <div className="tbl-wrapper"><table>
                      <thead><tr><th>#</th><th>Name</th><th>Department</th><th>Joined</th></tr></thead>
                      <tbody>{parts.waitlist.map(w=>(
                        <tr key={w.student_id}><td><span className="badge badge-warning">#{w.position}</span></td><td>{w.name}</td><td style={{fontSize:12,color:'var(--n-400)'}}>{w.department}</td><td style={{fontSize:12,color:'var(--n-400)'}}>{fmt(w.joined_at)}</td></tr>
                      ))}</tbody>
                    </table></div></>
                  )}
                </>}
            </div>
          )}

          {/* ANALYTICS */}
          {tab==='analytics'&&(
            <div>
              {!analytics
                ?(selId?<div className="loading"><div className="spinner"/>Loading analytics...</div>:<div className="empty-state"><div className="empty-icon">📊</div><h3>Select an event</h3><p>Go to My Events and click 📊 on an approved event</p></div>)
                :<>
                  <h2 style={{fontWeight:900,fontSize:20,marginBottom:20,fontFamily:'var(--font-display)'}}>{analytics.event_name}</h2>
                  <div className="stats-row" style={{marginBottom:24}}>
                    {[
                      {c:'#0ea5e9',i:'📋',v:analytics.registered,l:'Registered'},
                      {c:'#22c55e',i:'✅',v:analytics.checked_in,l:'Attended'},
                      {c:'#f59e0b',i:'⏳',v:analytics.waitlisted,l:'Waitlisted'},
                      {c:'#8b5cf6',i:'📊',v:`${analytics.fill_rate}%`,l:'Fill Rate'},
                      {c:'#14b8a6',i:'🎯',v:`${analytics.attendance_rate}%`,l:'Attend Rate'},
                      {c:'#f59e0b',i:'⭐',v:analytics.avg_rating||'—',l:'Avg Rating'},
                    ].map(s=><div className="scard" key={s.l}><div className="scard-accent" style={{background:s.c}}/><div className="icon">{s.i}</div><div className="value" style={{fontSize:22}}>{s.v}</div><div className="label">{s.l}</div></div>)}
                  </div>
                  <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:20}}>
                    <div className="card" style={{padding:24}}>
                      <h3 style={{fontWeight:800,marginBottom:16,fontSize:14,fontFamily:'var(--font-display)'}}>By Department</h3>
                      {analytics.dept_breakdown.map(d=>(
                        <div key={d.dept} style={{marginBottom:12}}>
                          <div style={{fontSize:13,marginBottom:4,display:'flex',justifyContent:'space-between'}}><span>{d.dept}</span></div>
                          <Bar v={d.count} max={analytics.registered}/>
                        </div>
                      ))}
                    </div>
                    <div className="card" style={{padding:24}}>
                      <h3 style={{fontWeight:800,marginBottom:16,fontSize:14,fontFamily:'var(--font-display)'}}>Rating Distribution</h3>
                      {analytics.rating_distribution.map(r=>(
                        <div key={r.rating} style={{marginBottom:10}}>
                          <div style={{fontSize:13,marginBottom:4}}>{'⭐'.repeat(r.rating)}</div>
                          <Bar v={r.count} max={Math.max(...analytics.rating_distribution.map(x=>x.count),1)} color="#f59e0b"/>
                        </div>
                      ))}
                    </div>
                  </div>
                  {analytics.reg_over_time?.length>0&&(
                    <div className="card" style={{padding:24,marginTop:20}}>
                      <h3 style={{fontWeight:800,marginBottom:20,fontSize:14,fontFamily:'var(--font-display)'}}>Registrations Over Time</h3>
                      <div style={{display:'flex',gap:8,alignItems:'flex-end',height:90}}>
                        {analytics.reg_over_time.map(d=>{
                          const mx=Math.max(...analytics.reg_over_time.map(x=>x.count),1);
                          const h=(d.count/mx)*80;
                          return(
                            <div key={d.date} style={{flex:1,display:'flex',flexDirection:'column',alignItems:'center',gap:4}}>
                              <span style={{fontSize:10,color:'var(--p-500)',fontWeight:700}}>{d.count}</span>
                              <div style={{width:'100%',height:`${h}px`,background:'linear-gradient(180deg,var(--p-400),var(--p-600))',borderRadius:'4px 4px 0 0',minHeight:3}} title={d.date}/>
                              <span style={{fontSize:9,color:'var(--n-400)',writingMode:'vertical-lr',transform:'rotate(180deg)',whiteSpace:'nowrap'}}>{d.date}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </>}
            </div>
          )}

          {/* ANNOUNCE */}
          {tab==='announce'&&(
            <div style={{maxWidth:620}}>
              <div className="card" style={{padding:28}}>
                <h3 style={{fontWeight:900,marginBottom:6,fontFamily:'var(--font-display)'}}>📢 Send Announcement</h3>
                <p style={{fontSize:13,color:'var(--n-400)',marginBottom:24}}>All registered participants receive an in-app notification.</p>
                <div className="form-group"><label className="form-label">Select Event *</label>
                  <select className="form-control" value={selId||''} onChange={e=>setSelId(parseInt(e.target.value))}>
                    <option value="">Choose an event...</option>
                    {events.filter(e=>e.status==='approved').map(e=><option key={e.id} value={e.id}>{e.name} ({e.registered_count} registered)</option>)}
                  </select></div>
                <div className="form-group"><label className="form-label">Title *</label>
                  <input className="form-control" value={ann.title} onChange={e=>setAnn({...ann,title:e.target.value})} placeholder="e.g. Change of venue"/></div>
                <div className="form-group"><label className="form-label">Message *</label>
                  <textarea className="form-control" rows={5} value={ann.message} onChange={e=>setAnn({...ann,message:e.target.value})} placeholder="Announcement details..."/></div>
                <button className="btn btn-primary" onClick={sendAnn}>Send to Registrants 📨</button>
              </div>
            </div>
          )}

          {/* PROFILE */}
          {tab==='profile'&&profile&&(
            <div style={{maxWidth:480}}>
              <div className="profile-hero">
                <div className="profile-av-lg" style={{background:'linear-gradient(135deg,#8b5cf6,#6d28d9)'}}>{initials}</div>
                <div><h2>{profile.name}</h2><p>{profile.organization} · {profile.email}</p></div>
              </div>
              <div className="card" style={{padding:28}}>
                {[['Email',profile.email],['Organization',profile.organization||'Not set'],['Phone',profile.phone||'Not set']].map(([l,v])=>(
                  <div key={l} style={{display:'flex',padding:'12px 0',borderBottom:'1px solid var(--n-200)',gap:20}}>
                    <span style={{fontSize:12,fontWeight:700,color:'var(--n-400)',width:110,flexShrink:0}}>{l}</span>
                    <span style={{fontSize:13,color:'var(--n-700)'}}>{v}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
