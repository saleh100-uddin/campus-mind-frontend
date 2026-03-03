import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { studentAPI, eventAPI, leaderboardAPI, chatAPI, BASE_URL, WS_URL } from '../services/api';

const TABS = [
  { id:'browse',          icon:'🎯', label:'Browse Events' },
  { id:'myevents',        icon:'📋', label:'My Events' },
  { id:'checkin',         icon:'✅', label:'Check In' },
  { id:'recommendations', icon:'🤖', label:'For You' },
  { id:'leaderboard',     icon:'🏆', label:'Leaderboard' },
  { id:'chat',            icon:'💬', label:'Support Chat' },
  { id:'profile',         icon:'👤', label:'Profile' },
  { id:'notifications',   icon:'🔔', label:'Alerts' },
];

function fmt(iso, opts) { if (!iso) return 'TBD'; return new Date(iso).toLocaleString('en-US', opts||{month:'short',day:'numeric',year:'numeric',hour:'2-digit',minute:'2-digit'}); }
function fmtShort(iso) { return fmt(iso,{month:'short',day:'numeric'}); }

/* ── QR Pass Modal ─────────────────────────────────────────── */
function QRModal({studentId,eventId,eventName,onClose}) {
  const url = `${BASE_URL}/api/qr/pass/${studentId}/${eventId}`;
  const [loaded,setLoaded]=useState(false);
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" style={{maxWidth:380}} onClick={e=>e.stopPropagation()}>
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:4}}>
          <div><h2 style={{fontSize:20}}>📱 Event Pass</h2><p style={{color:'var(--n-400)',fontSize:12,marginTop:2}}>{eventName}</p></div>
          <button onClick={onClose} style={{background:'none',border:'none',fontSize:22,cursor:'pointer',color:'var(--n-400)'}}>×</button>
        </div>
        <div style={{textAlign:'center',padding:'20px 0'}}>
          {!loaded&&<div className="loading"><div className="spinner"/>Generating QR...</div>}
          <img src={url} alt="QR Pass" style={{maxWidth:'100%',borderRadius:12,display:loaded?'block':'none',margin:'0 auto'}} onLoad={()=>setLoaded(true)} onError={()=>setLoaded(true)}/>
        </div>
        <div style={{background:'var(--p-50)',border:'1px solid var(--p-100)',borderRadius:'var(--r)',padding:'12px 16px',marginBottom:16,fontSize:13,color:'var(--p-700)',lineHeight:1.5}}>
          💡 This QR code is <strong>real & scannable</strong>. Show it at the event for instant check-in.
        </div>
        <div style={{display:'flex',gap:10,justifyContent:'center'}}>
          <a href={url} download={`event-pass-${eventId}.svg`} className="btn btn-primary btn-sm">⬇ Download</a>
          <button className="btn btn-ghost btn-sm" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}

/* ── Discussion Section ─────────────────────────────────────── */
function DiscussionSection({eventId}) {
  const [posts,setPosts]=useState([]);
  const [msg,setMsg]=useState('');
  const [replyTo,setReplyTo]=useState(null);
  const load=useCallback(async()=>{try{const r=await eventAPI.getDiscussions(eventId);setPosts(r.data.discussions||[]);}catch{}},[eventId]);
  useEffect(()=>{load();},[load]);
  const post=async()=>{
    if(!msg.trim())return;
    try{await eventAPI.postDiscussion(eventId,{message:msg,parent_id:replyTo});setMsg('');setReplyTo(null);load();}catch{}
  };
  return(
    <div style={{marginTop:20}}>
      <p style={{fontWeight:800,fontSize:13,marginBottom:14,fontFamily:'var(--font-display)'}}>💬 Event Q&A Board</p>
      <div style={{display:'flex',gap:8,marginBottom:16}}>
        <input className="form-control" style={{flex:1}} placeholder={replyTo?'Write a reply...':'Ask a question or share info...'} value={msg} onChange={e=>setMsg(e.target.value)} onKeyDown={e=>e.key==='Enter'&&post()}/>
        {replyTo&&<button className="btn btn-ghost btn-sm" onClick={()=>setReplyTo(null)}>✕</button>}
        <button className="btn btn-primary btn-sm" onClick={post}>Post</button>
      </div>
      <div style={{display:'flex',flexDirection:'column',gap:8}}>
        {posts.map(p=>(
          <div key={p.id} style={{background:'var(--n-50)',borderRadius:'var(--r)',padding:14,border:'1px solid var(--n-200)'}}>
            {p.is_pinned&&<span className="badge badge-warning" style={{marginBottom:6,display:'inline-block'}}>📌 Pinned</span>}
            <div style={{display:'flex',justifyContent:'space-between',marginBottom:4}}>
              <strong style={{fontSize:13}}>{p.student_name}</strong>
              <span style={{fontSize:11,color:'var(--n-300)'}}>{fmtShort(p.created_at)}</span>
            </div>
            <p style={{fontSize:13.5,color:'var(--n-700)',marginBottom:6,lineHeight:1.5}}>{p.message}</p>
            {p.replies?.map(r=>(
              <div key={r.id} style={{marginLeft:16,borderLeft:'2px solid var(--p-200)',paddingLeft:12,marginBottom:6,marginTop:6}}>
                <strong style={{fontSize:12,color:'var(--p-600)'}}>{r.student_name}</strong>
                <span style={{fontSize:11,color:'var(--n-300)',marginLeft:8}}>{fmtShort(r.created_at)}</span>
                <p style={{fontSize:13,color:'var(--n-600)',marginTop:2,lineHeight:1.4}}>{r.message}</p>
              </div>
            ))}
            <button style={{fontSize:11,background:'none',border:'none',color:'var(--p-500)',cursor:'pointer',fontWeight:700,marginTop:2}} onClick={()=>setReplyTo(p.id)}>↩ Reply</button>
          </div>
        ))}
        {posts.length===0&&<p style={{fontSize:13,color:'var(--n-400)',textAlign:'center',padding:20}}>No posts yet. Be the first to start the conversation!</p>}
      </div>
    </div>
  );
}

/* ── Calendar ───────────────────────────────────────────────── */
function CalendarView({events}) {
  const [month,setMonth]=useState(new Date());
  const y=month.getFullYear(),m=month.getMonth();
  const firstDay=new Date(y,m,1).getDay();
  const daysInMonth=new Date(y,m+1,0).getDate();
  const today=new Date();
  const eventsByDay=useMemo(()=>{
    const map={};
    events.forEach(ev=>{
      if(!ev.event_date)return;
      const d=new Date(ev.event_date);
      if(d.getFullYear()===y&&d.getMonth()===m){const day=d.getDate();if(!map[day])map[day]=[];map[day].push(ev);}
    });
    return map;
  },[events,y,m]);
  const cells=[];
  for(let i=0;i<firstDay;i++)cells.push(null);
  for(let i=1;i<=daysInMonth;i++)cells.push(i);
  return(
    <div className="cal-root">
      <div className="cal-header">
        <button className="btn btn-ghost btn-sm" onClick={()=>setMonth(new Date(y,m-1))}>←</button>
        <strong style={{fontSize:14,fontFamily:'var(--font-display)'}}>{month.toLocaleString('default',{month:'long',year:'numeric'})}</strong>
        <button className="btn btn-ghost btn-sm" onClick={()=>setMonth(new Date(y,m+1))}>→</button>
      </div>
      <div className="cal-grid">
        {['Su','Mo','Tu','We','Th','Fr','Sa'].map(d=><div key={d} className="cal-dow">{d}</div>)}
        {cells.map((day,i)=>{
          const evs=day?(eventsByDay[day]||[]):[];
          const isToday=day&&new Date(y,m,day).toDateString()===today.toDateString();
          return(
            <div key={i} className={`cal-cell${isToday?' today':''}`}>
              {day&&<div className="cal-day">{day}</div>}
              {evs.slice(0,2).map(ev=><div key={ev.event_id||ev.id} className="cal-ev-dot" title={ev.event_name||ev.name}>{ev.event_name||ev.name}</div>)}
              {evs.length>2&&<span style={{fontSize:9,color:'var(--p-500)'}}>+{evs.length-2}</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ── Live Chat Component ────────────────────────────────────── */
function StudentChat({user}) {
  const [messages,setMessages]=useState([]);
  const [input,setInput]=useState('');
  const [adminOnline,setAdminOnline]=useState(false);
  const [connected,setConnected]=useState(false);
  const [sending,setSending]=useState(false);
  const wsRef=useRef(null);
  const msgsEndRef=useRef(null);
  const sid=user?.student_id;
  const token=localStorage.getItem('token');
  const initials=(user?.name||'S').split(' ').map(w=>w[0]).join('').slice(0,2).toUpperCase();

  useEffect(()=>{
    if(!sid||!token)return;
    // Load history first
    chatAPI.getHistory(sid,0).then(r=>{setMessages(r.data.messages||[]);setAdminOnline(r.data.admin_online||false);}).catch(()=>{});
    // Connect WebSocket
    const ws=new WebSocket(`${WS_URL}/ws/chat/student/${sid}?token=${token}`);
    wsRef.current=ws;
    ws.onopen=()=>setConnected(true);
    ws.onclose=()=>{setConnected(false);};
    ws.onmessage=e=>{
      try{
        const d=JSON.parse(e.data);
        if(d.type==='status'){setAdminOnline(d.admin_online);}
        else if(d.type==='message'){setMessages(prev=>{const exists=prev.find(m=>m.id===d.id);return exists?prev:[...prev,d];});}
      }catch{}
    };
    return()=>{try{ws.close();}catch{}};
  },[sid,token]);

  useEffect(()=>{msgsEndRef.current?.scrollIntoView({behavior:'smooth'});},[messages]);

  const send=async(isPwdReq=false)=>{
    const text=isPwdReq?'🔑 I forgot my password. Can you send it to me?':input.trim();
    if(!text)return;
    setSending(true);
    const payload={type:'message',message:text,is_pwd_request:isPwdReq};
    if(connected&&wsRef.current?.readyState===1){
      wsRef.current.send(JSON.stringify(payload));
      if(!isPwdReq)setInput('');
    } else {
      // Fallback REST
      try{
        await chatAPI.sendRest({student_id:sid,sender_role:'student',message:text,is_pwd_request:isPwdReq});
        const r=await chatAPI.getHistory(sid,messages[messages.length-1]?.id||0);
        setMessages(prev=>[...prev,...(r.data.messages||[])]);
      }catch{}
      if(!isPwdReq)setInput('');
    }
    setSending(false);
  };

  return(
    <div className="chat-container" style={{flexDirection:'column'}}>
      <div className="chat-main-header">
        <div>
          <h3>💬 Support Chat</h3>
          <p>Chat with admin — ask questions, get help, or request password reset</p>
        </div>
        <div style={{display:'flex',gap:8,alignItems:'center'}}>
          <span className={`ws-status ${connected?'ws-connected':'ws-disconnected'}`}>{connected?'Live':'Offline'}</span>
          <span style={{fontSize:12,color:adminOnline?'var(--a-600)':'var(--n-400)',fontWeight:600,display:'flex',alignItems:'center',gap:4}}>
            <span style={{width:7,height:7,borderRadius:'50%',background:adminOnline?'var(--a-500)':'var(--n-300)',display:'inline-block'}}/>
            Admin {adminOnline?'Online':'Offline'}
          </span>
        </div>
      </div>

      <div className="chat-messages">
        {messages.length===0&&(
          <div className="chat-empty">
            <div style={{fontSize:48}}>💬</div>
            <h3>Start a conversation</h3>
            <p>Ask admin anything or request your password if you forgot it.</p>
          </div>
        )}
        {messages.map((m,i)=>{
          const isMe=m.sender_role==='student';
          return(
            <div key={m.id||i} className={`chat-msg ${isMe?'from-me':'from-them'}`}>
              <div className={`chat-msg-av ${isMe?'':'admin-av'}`}>{isMe?initials:'A'}</div>
              <div className="chat-bubble-wrap">
                {!isMe&&<span className="chat-sender">Admin</span>}
                <div className={`chat-bubble ${m.is_pwd_request?'pwd-req':''}`}>{m.message}</div>
                <span className="chat-msg-time">{m.created_at?fmt(m.created_at,{hour:'2-digit',minute:'2-digit'}):''}</span>
              </div>
            </div>
          );
        })}
        <div ref={msgsEndRef}/>
      </div>

      <div className="chat-input-area">
        <button className="chat-pwd-btn" onClick={()=>send(true)} title="Request password via chat & email">
          🔑 Forgot Password
        </button>
        <textarea className="form-control" placeholder="Type a message... (Enter to send)" value={input}
          onChange={e=>setInput(e.target.value)}
          onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();send();}}}
          style={{resize:'none',minHeight:42,maxHeight:120}}/>
        <button className="btn btn-primary btn-sm" onClick={()=>send()} disabled={!input.trim()||sending}>Send ↑</button>
      </div>

      {!adminOnline&&(
        <div style={{padding:'10px 18px',background:'var(--w-50)',borderTop:'1px solid var(--w-200)',fontSize:12,color:'var(--w-600)',fontWeight:500}}>
          ⚠️ Admin is offline. Your message is saved and they'll reply when back. For password requests, we'll auto-email you.
        </div>
      )}
    </div>
  );
}

/* ── Review Modal ───────────────────────────────────────────── */
function ReviewModal({ev,onClose,onDone,showMsg}) {
  const [rating,setRating]=useState(5);const[comment,setComment]=useState('');
  const submit=async e=>{
    e.preventDefault();
    try{await eventAPI.addReview(ev.event_id,{rating,comment});showMsg('success','⭐ Review submitted!');onClose();onDone();}
    catch(err){showMsg('error',err.response?.data?.detail||'Failed');}
  };
  return(
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e=>e.stopPropagation()}>
        <h2>Rate Event</h2>
        <p style={{color:'var(--n-400)',marginBottom:20,fontSize:13}}>{ev.event_name}</p>
        <form onSubmit={submit}>
          <div className="form-group">
            <label className="form-label">Your Rating</label>
            <div style={{display:'flex',gap:8,marginTop:6}}>
              {[1,2,3,4,5].map(r=><button key={r} type="button" onClick={()=>setRating(r)} style={{fontSize:28,background:'none',border:'none',cursor:'pointer',opacity:r<=rating?1:0.2,transition:'0.14s',filter:r<=rating?'none':'grayscale(1)'}}>⭐</button>)}
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Comment (optional)</label>
            <textarea className="form-control" rows={4} value={comment} onChange={e=>setComment(e.target.value)} placeholder="Share your experience..."/>
          </div>
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-success btn-sm">Submit Review</button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ── Event Detail + Discussions Modal ──────────────────────── */
function EventDetailModal({ev,onClose}) {
  return(
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" style={{maxWidth:640}} onClick={e=>e.stopPropagation()}>
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:16}}>
          <div><span className="badge badge-primary" style={{marginBottom:8}}>{ev.category}</span><h2>{ev.name||ev.event_name}</h2></div>
          <button onClick={onClose} style={{background:'none',border:'none',fontSize:22,cursor:'pointer',color:'var(--n-400)'}}>×</button>
        </div>
        {(ev.is_online||ev.meeting_link)&&ev.meeting_link&&(
          <div className="alert alert-info" style={{marginBottom:16}}>🌐 Online: <a href={ev.meeting_link} target="_blank" rel="noopener noreferrer" style={{color:'var(--p-600)',fontWeight:600}}>{ev.meeting_link}</a></div>
        )}
        <DiscussionSection eventId={ev.id||ev.event_id}/>
        <div className="modal-actions"><button className="btn btn-ghost btn-sm" onClick={onClose}>Close</button></div>
      </div>
    </div>
  );
}

/* ── Profile Edit ───────────────────────────────────────────── */
function ProfileEdit({profile,onSaved}) {
  const [form,setForm]=useState({name:profile.name,phone:profile.phone||'',bio:profile.bio||''});
  const [saved,setSaved]=useState(false);
  const submit=async e=>{
    e.preventDefault();
    await studentAPI.updateProfile(form);
    setSaved(true);setTimeout(()=>setSaved(false),3000);onSaved();
  };
  return(
    <div className="card" style={{padding:28}}>
      <h3 style={{fontWeight:800,marginBottom:20,fontSize:16,fontFamily:'var(--font-display)'}}>Edit Profile</h3>
      {saved&&<div className="alert alert-success">✓ Profile updated!</div>}
      <form onSubmit={submit}>
        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:16}}>
          <div className="form-group"><label className="form-label">Display Name</label><input className="form-control" value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></div>
          <div className="form-group"><label className="form-label">Phone</label><input className="form-control" value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})} placeholder="+880..."/></div>
        </div>
        <div className="form-group"><label className="form-label">Bio</label><textarea className="form-control" rows={3} value={form.bio} onChange={e=>setForm({...form,bio:e.target.value})} placeholder="Tell others about yourself..."/></div>
        <button type="submit" className="btn btn-primary">Save Changes</button>
      </form>
    </div>
  );
}

/* ══ Main Dashboard ═════════════════════════════════════════════ */
export default function StudentDashboard() {
  const navigate=useNavigate();
  const [tab,setTab]=useState('browse');
  const user=JSON.parse(localStorage.getItem('user')||'{}');
  const [profile,setProfile]=useState(null);
  const [events,setEvents]=useState([]);
  const [myEvents,setMyEvents]=useState([]);
  const [notifs,setNotifs]=useState([]);
  const [recs,setRecs]=useState([]);
  const [analysis,setAnalysis]=useState(null);
  const [leaderboard,setLeaderboard]=useState([]);
  const [waitlists,setWaitlists]=useState([]);
  const [alerts,setAlerts]=useState([]);
  const [loading,setLoading]=useState(false);
  const [msgAlert,setMsgAlert]=useState({type:'',text:''});
  const [qrModal,setQrModal]=useState(null);
  const [detailModal,setDetailModal]=useState(null);
  const [reviewModal,setReviewModal]=useState(null);
  const [filterCat,setFilterCat]=useState('');
  const [searchQ,setSearchQ]=useState('');
  const [showCal,setShowCal]=useState(false);
  const [ciForm,setCiForm]=useState({student_id:user.student_id||'',event_id:''});
  const [ciResult,setCiResult]=useState(null);
  const [ciMode,setCiMode]=useState('manual');
  const [qrInput,setQrInput]=useState('');
  const [chatUnread,setChatUnread]=useState(0);

  const showMsg=(type,text)=>{setMsgAlert({type,text});setTimeout(()=>setMsgAlert({type:'',text:''}),5000);};

  const load=useCallback(async()=>{
    setLoading(true);
    try{
      const [p,e,me,n,wl,al]=await Promise.all([
        studentAPI.getProfile(),eventAPI.getAll(),
        studentAPI.getEvents(),studentAPI.getNotifications(),
        studentAPI.getWaitlists(),
        studentAPI.getAlerts()
      ]);
      setProfile(p.data);setEvents(e.data.events||[]);
      setMyEvents(me.data.events||[]);setNotifs(n.data.notifications||[]);
      setWaitlists(wl.data.waitlists||[]);
      setAlerts(al.data.alerts||[]);
    }catch{showMsg('error','Failed to load data');}finally{setLoading(false);}
  },[]);

  useEffect(()=>{load();},[load]);

  // Load recs when tab opens
  useEffect(()=>{
    if(tab==='recommendations'){
      studentAPI.getRecommendations().then(r=>{setRecs(r.data.recommendations||[]);setAnalysis(r.data.analysis);}).catch(()=>{});
    }
    if(tab==='leaderboard'){
      leaderboardAPI.get(20).then(r=>setLeaderboard(r.data.leaderboard||[])).catch(()=>{});
    }
    if(tab==='chat'){
      chatAPI.getHistory(user.student_id,0).then(r=>setChatUnread(0)).catch(()=>{});
    }
  },[tab,user.student_id]);

  // Poll chat unread count
  useEffect(()=>{
    const poll=setInterval(async()=>{
      if(tab!=='chat'){
        try{const r=await chatAPI.getHistory(user.student_id,0);setChatUnread(r.data.unread_count||0);}catch{}
      }
    },15000);
    return()=>clearInterval(poll);
  },[tab,user.student_id]);

  const register=async(eventId,intOnly=false)=>{
    try{
      const r=await eventAPI.register({event_id:eventId,interested_only:intOnly});
      if(r.data.on_waitlist)showMsg('success',`⏳ Full! You're #${r.data.position} on the waitlist.`);
      else showMsg('success',intOnly?'✓ Marked interested!':'🎉 Registered! QR pass ready in My Events.');
      load();
    }catch(err){showMsg('error',err.response?.data?.detail||'Failed to register');}
  };

  const cancelReg=async eventId=>{
    if(!window.confirm('Cancel registration?'))return;
    try{await eventAPI.cancelReg(eventId);showMsg('success','Registration cancelled');load();}
    catch(err){showMsg('error',err.response?.data?.detail||'Cannot cancel');}
  };

  const checkIn=async e=>{
    e.preventDefault();setCiResult(null);
    try{const r=await eventAPI.checkIn({student_id:parseInt(ciForm.student_id),event_id:parseInt(ciForm.event_id)});setCiResult({ok:true,data:r.data});load();}
    catch(err){setCiResult({ok:false,msg:err.response?.data?.detail||'Check-in failed'});}
  };

  const checkInQR=async()=>{
    const t=qrInput.trim().replace(/^CM:/,'');
    if(!t)return;setCiResult(null);
    try{const r=await eventAPI.checkInByQR(t);setCiResult({ok:true,data:r.data});load();}
    catch(err){setCiResult({ok:false,msg:err.response?.data?.detail||'Invalid QR token'});}
  };

  const leaveWL=async eventId=>{
    try{await studentAPI.leaveWaitlist(eventId);showMsg('success','Left waitlist');load();}catch{showMsg('error','Failed');}
  };

  const setAlert=async eventId=>{
    try{
      await eventAPI.setAlert(eventId);
      showMsg('success','🔔 Alert set! You\'ll be notified when a spot opens.');
      load();
    }catch(err){showMsg('error',err.response?.data?.detail||'Failed to set alert');}
  };

  const removeAlert=async eventId=>{
    try{
      await eventAPI.removeAlert(eventId);
      showMsg('success','Alert removed');
      load();
    }catch(err){showMsg('error',err.response?.data?.detail||'Failed');}
  };

  const logout=()=>{localStorage.clear();navigate('/');};
  const isReg=id=>myEvents.some(e=>e.event_id===id&&!e.interested_only);
  const isInt=id=>myEvents.some(e=>e.event_id===id&&e.interested_only);
  const onWL=id=>waitlists.some(w=>w.event_id===id);
  const hasAlert=id=>alerts.some(a=>a.event_id===id&&!a.triggered);
  const cats=[...new Set(events.map(e=>e.category))];
  const filtered=events.filter(e=>(!filterCat||e.category===filterCat)&&(!searchQ||e.name.toLowerCase().includes(searchQ.toLowerCase())));
  const unread=notifs.filter(n=>!n.read).length;
  const initials=(profile?.name||user.name||'S').split(' ').map(w=>w[0]).join('').slice(0,2).toUpperCase();

  return(
    <div className="dashboard">
      {/* Sidebar */}
      <aside className="sidebar">
        <div className="sidebar-logo">
          <div className="sidebar-brand"><div className="sidebar-mark">CM</div><span className="sidebar-name">Campus Mind</span></div>
          <div className="sidebar-role">Student Portal</div>
        </div>
        <nav className="sidebar-nav">
          {TABS.map(t=>(
            <button key={t.id} className={`nav-item${tab===t.id?' active':''}`} onClick={()=>setTab(t.id)}>
              <span className="nav-icon">{t.icon}</span>{t.label}
              {t.id==='notifications'&&unread>0&&<span className="nav-badge">{unread}</span>}
              {t.id==='chat'&&chatUnread>0&&<span className="nav-badge">{chatUnread}</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div className="user-tile">
            <div className="user-av">{initials}</div>
            <div className="user-info"><strong>{profile?.name||user.name}</strong><span>⭐ {profile?.points||0} pts · Lv.{profile?.level||1}</span></div>
          </div>
          <button className="logout-btn" onClick={logout}>🚪 Logout</button>
        </div>
      </aside>

      {/* Main */}
      <main className="main-content">
        <div className="topbar">
          <div className="topbar-left">
            <h1>{TABS.find(t=>t.id===tab)?.label}</h1>
            <p>ID: {user.student_id} · {profile?.department}</p>
          </div>
          <div className="topbar-right">
            {msgAlert.text&&<div className={`alert alert-${msgAlert.type==='error'?'error':'success'}`} style={{marginBottom:0,fontSize:12}}>{msgAlert.text}</div>}
          </div>
        </div>

        <div className="content-area">
          {loading&&tab!=='checkin'&&tab!=='chat'&&<div className="loading"><div className="spinner"/>Loading...</div>}

          {/* ── BROWSE ── */}
          {tab==='browse'&&!loading&&(
            <div>
              <div style={{display:'flex',gap:10,marginBottom:18,flexWrap:'wrap',alignItems:'center'}}>
                <input className="form-control" placeholder="🔍 Search events..." value={searchQ} onChange={e=>setSearchQ(e.target.value)} style={{flex:'1 1 180px',minWidth:0}}/>
                <div style={{display:'flex',gap:5,flexWrap:'wrap'}}>
                  <button className={`btn btn-sm ${!filterCat?'btn-primary':'btn-ghost'}`} onClick={()=>setFilterCat('')}>All</button>
                  {cats.map(c=><button key={c} className={`btn btn-sm ${filterCat===c?'btn-primary':'btn-ghost'}`} onClick={()=>setFilterCat(c)}>{c}</button>)}
                </div>
                <button className={`btn btn-sm ${showCal?'btn-primary':'btn-ghost'}`} onClick={()=>setShowCal(!showCal)}>📅 Calendar</button>
              </div>

              {showCal&&<div style={{marginBottom:24}}><CalendarView events={myEvents}/></div>}

              {filtered.length===0
                ?<div className="empty-state"><div className="empty-icon">🎭</div><h3>No events found</h3><p>Try a different filter or check back later</p></div>
                :<div className="events-grid">
                  {filtered.map(ev=>{
                    const reg=isReg(ev.id),interested=isInt(ev.id),wl=onWL(ev.id),alerted=hasAlert(ev.id);
                    const urgency=ev.capacity_urgency||'ok';
                    return(
                      <div className={`ecard${urgency==='critical'?' ecard-urgent':urgency==='warning'?' ecard-warning':''}`} key={ev.id}>
                        <div className="ecard-top">
                          <div style={{display:'flex',gap:6,marginBottom:8,flexWrap:'wrap',alignItems:'center'}}>
                            <span className="ecard-cat">{ev.category}</span>
                            {ev.is_online&&<span className="badge badge-teal">🌐 Online</span>}
                            {urgency==='full'&&!wl&&!reg&&<span className="badge badge-danger" style={{animation:'pulse 1.5s infinite'}}>🔴 Full</span>}
                            {urgency==='critical'&&!reg&&<span className="badge badge-danger" style={{fontWeight:900}}>🔥 Only {ev.spots_left} left!</span>}
                            {urgency==='warning'&&!reg&&<span className="badge badge-warning">⚡ {ev.spots_left} spots left</span>}
                            {urgency==='low'&&!reg&&<span className="badge badge-warning" style={{opacity:.8}}>👥 Filling up</span>}
                            {alerted&&<span className="badge" style={{background:'#ede9fe',color:'#7c3aed',fontSize:11}}>🔔 Alerting</span>}
                          </div>
                          <div className="ecard-name">{ev.name}</div>
                          <div className="ecard-desc">{ev.description}</div>
                        </div>
                        <div className="ecard-body">
                          {/* Capacity bar */}
                          {ev.capacity>0&&!reg&&(
                            <div style={{marginBottom:10}}>
                              <div style={{display:'flex',justifyContent:'space-between',fontSize:11,color:'var(--n-400)',marginBottom:4}}>
                                <span>{urgency==='full'?'Event Full':urgency==='critical'?`Only ${ev.spots_left} spot${ev.spots_left!==1?'s':''} left!`:urgency==='warning'?`${ev.spots_left} of ${ev.capacity} spots left`:`${ev.spots_left} of ${ev.capacity} spots available`}</span>
                                <span>{Math.round((ev.registered_count/ev.capacity)*100)}% full</span>
                              </div>
                              <div style={{height:6,background:'var(--n-200)',borderRadius:99,overflow:'hidden'}}>
                                <div style={{
                                  height:'100%',borderRadius:99,transition:'width 0.3s',
                                  width:`${Math.min(100,(ev.registered_count/ev.capacity)*100)}%`,
                                  background: urgency==='full'||urgency==='critical'?'#ef4444':urgency==='warning'||urgency==='low'?'#f59e0b':'#10b981'
                                }}/>
                              </div>
                            </div>
                          )}
                          <div className="ecard-meta">
                            {ev.event_date&&<div className="emeta">📅 {fmtShort(ev.event_date)}</div>}
                            {ev.location&&<div className="emeta">📍 {ev.location}</div>}
                            <div className="emeta">⭐ +{ev.points_reward}pts</div>
                            {ev.average_rating>0&&<div className="emeta">⭐{ev.average_rating}</div>}
                          </div>
                          {ev.registration_deadline&&<div className="ecard-deadline">⏰ Reg closes: {fmtShort(ev.registration_deadline)}</div>}
                          <div className="ecard-actions">
                            {reg?(
                              <><span className="badge badge-success" style={{padding:'5px 12px',fontSize:12}}>✓ Registered</span>
                              <button className="btn btn-ghost btn-sm" onClick={()=>cancelReg(ev.id)}>Cancel</button>
                              <button className="btn btn-ghost btn-sm" onClick={()=>setDetailModal(ev)}>Q&A</button></>
                            ):wl?(
                              <><span className="badge badge-warning" style={{padding:'5px 12px',fontSize:12}}>⏳ #{waitlists.find(w=>w.event_id===ev.id)?.position||'?'} on Waitlist</span>
                              <button className="btn btn-ghost btn-sm" onClick={()=>leaveWL(ev.id)}>Leave</button></>
                            ):interested?(
                              <><span className="badge badge-teal" style={{fontSize:12,padding:'5px 12px'}}>✦ Bookmarked</span>
                              {!ev.is_full&&<button className="btn btn-primary btn-sm" onClick={()=>register(ev.id)}>Register</button>}
                              {ev.is_full&&!alerted&&<button className="btn btn-sm" style={{background:'#ede9fe',color:'#7c3aed',border:'none',borderRadius:'var(--r)',cursor:'pointer',fontWeight:700,fontSize:12,padding:'5px 12px'}} onClick={()=>setAlert(ev.id)}>🔔 Alert Me</button>}
                              {ev.is_full&&alerted&&<button className="btn btn-ghost btn-sm" onClick={()=>removeAlert(ev.id)}>🔕 Cancel Alert</button>}</>
                            ):ev.is_full?(
                              <div style={{display:'flex',gap:6,flexWrap:'wrap'}}>
                                {alerted
                                  ?<button className="btn btn-sm" style={{background:'#ede9fe',color:'#7c3aed',border:'1px solid #c4b5fd',borderRadius:'var(--r)',cursor:'pointer',fontWeight:700,fontSize:12,padding:'5px 12px'}} onClick={()=>removeAlert(ev.id)}>🔕 Cancel Alert</button>
                                  :<button className="btn btn-sm" style={{background:'#ede9fe',color:'#7c3aed',border:'none',borderRadius:'var(--r)',cursor:'pointer',fontWeight:700,fontSize:12,padding:'5px 12px'}} onClick={()=>setAlert(ev.id)}>🔔 Alert Me When Open</button>
                                }
                                {ev.waitlist_count<ev.capacity&&<button className="btn btn-warning btn-sm" onClick={()=>register(ev.id)}>⏳ Join Waitlist</button>}
                              </div>
                            ):(
                              <><button className="btn btn-primary btn-sm" onClick={()=>register(ev.id)}>Register</button>
                              <button className="btn btn-ghost btn-sm" onClick={()=>register(ev.id,true)}>+ Bookmark</button>
                              <button className="btn btn-ghost btn-sm" onClick={()=>setDetailModal(ev)}>Q&A</button></>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>}
            </div>
          )}

          {/* ── MY EVENTS ── */}
          {tab==='myevents'&&!loading&&(
            <div>
              {myEvents.length>0&&<div style={{marginBottom:24}}><div className="sec-header"><h2>My Calendar</h2></div><CalendarView events={myEvents}/></div>}
              {waitlists.length>0&&(
                <div style={{marginBottom:24}}>
                  <div className="sec-header"><h2>⏳ Waitlisted ({waitlists.length})</h2></div>
                  <div className="tbl-wrapper"><table><thead><tr><th>Event</th><th>Date</th><th>Position</th><th>Action</th></tr></thead>
                    <tbody>{waitlists.map(w=>(
                      <tr key={w.id}><td><strong>{w.event_name}</strong></td><td style={{fontSize:12,color:'var(--n-400)'}}>{fmtShort(w.event_date)}</td>
                      <td><span className="badge badge-warning">#{w.position}</span></td>
                      <td><button className="btn btn-ghost btn-sm" onClick={()=>leaveWL(w.event_id)}>Leave</button></td></tr>
                    ))}</tbody>
                  </table></div>
                </div>
              )}
              {/* Spot Alerts section */}
              {alerts.length>0&&(
                <div style={{marginBottom:24}}>
                  <div className="sec-header"><h2>🔔 Spot Alerts ({alerts.filter(a=>!a.triggered).length} active)</h2></div>
                  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fill,minmax(280px,1fr))',gap:12}}>
                    {alerts.map(alert=>(
                      <div key={alert.alert_id} style={{
                        background:alert.triggered?'var(--n-50)':'linear-gradient(135deg,#faf5ff,#ede9fe)',
                        border:`1px solid ${alert.triggered?'var(--n-200)':'#c4b5fd'}`,
                        borderRadius:'var(--r-lg)',padding:16,
                        opacity:alert.triggered?0.65:1
                      }}>
                        <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:8}}>
                          <div>
                            <span style={{fontSize:11,fontWeight:700,color:alert.triggered?'var(--n-400)':'#7c3aed',textTransform:'uppercase',letterSpacing:'.06em'}}>
                              {alert.triggered?'✓ Notified':'🔔 Watching'}
                            </span>
                            <div style={{fontWeight:700,fontSize:14,color:'var(--n-800)',marginTop:2}}>{alert.event_name}</div>
                            <div style={{fontSize:11,color:'var(--n-400)',marginTop:2}}>{alert.category} · {fmtShort(alert.event_date)}</div>
                          </div>
                          {!alert.triggered&&(
                            <button onClick={()=>removeAlert(alert.event_id)} style={{background:'none',border:'none',color:'var(--n-300)',cursor:'pointer',fontSize:18,lineHeight:1,padding:0}} title="Remove alert">×</button>
                          )}
                        </div>
                        {!alert.triggered&&(
                          <div style={{fontSize:12,color:'#7c3aed',background:'#f5f3ff',borderRadius:'var(--r)',padding:'6px 10px'}}>
                            {alert.is_full?`Full — you'll be notified when a spot opens`:`${alert.spots_left} spot${alert.spots_left!==1?'s':''} now open — register!`}
                          </div>
                        )}
                        {alert.triggered&&<div style={{fontSize:12,color:'var(--n-400)'}}>You were notified when a spot opened</div>}
                        {!alert.is_full&&!alert.triggered&&(
                          <button className="btn btn-primary btn-sm" style={{marginTop:10,width:'100%'}} onClick={()=>register(alert.event_id)}>
                            Register Now →
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="sec-header"><h2>Registered Events ({myEvents.filter(e=>!e.interested_only).length})</h2></div>
              {myEvents.length===0
                ?<div className="empty-state"><div className="empty-icon">📋</div><h3>No events yet</h3><p>Browse events and register to see them here</p></div>
                :<div className="tbl-wrapper"><table>
                  <thead><tr><th>Event</th><th>Date</th><th>Status</th><th>QR Pass</th><th>Actions</th></tr></thead>
                  <tbody>{myEvents.map(ev=>(
                    <tr key={ev.registration_id}>
                      <td>
                        <div style={{fontWeight:700,marginBottom:3}}>{ev.event_name}</div>
                        <div style={{display:'flex',gap:4,flexWrap:'wrap'}}>
                          <span className="badge badge-primary" style={{fontSize:10}}>{ev.category}</span>
                          {ev.is_online&&<span className="badge badge-teal" style={{fontSize:10}}>Online</span>}
                          {ev.is_past&&<span className="badge badge-gray" style={{fontSize:10}}>Past</span>}
                        </div>
                      </td>
                      <td style={{fontSize:12,color:'var(--n-400)'}}>{fmt(ev.event_date)}</td>
                      <td>{ev.interested_only?<span className="badge badge-teal">Interested</span>:ev.checked_in?<span className="badge badge-success">✓ Attended</span>:<span className="badge badge-warning">Registered</span>}</td>
                      <td>{!ev.interested_only&&ev.qr_code&&<button className="btn btn-sm btn-ghost" onClick={()=>setQrModal(ev)}>📱 QR Pass</button>}</td>
                      <td><div style={{display:'flex',gap:6}}>
                        {ev.checked_in&&<button className="btn btn-ghost btn-sm" onClick={()=>setReviewModal(ev)}>⭐ Rate</button>}
                        {!ev.checked_in&&!ev.interested_only&&!ev.is_past&&<button className="btn btn-ghost btn-sm" onClick={()=>cancelReg(ev.event_id)}>✗</button>}
                        <button className="btn btn-ghost btn-sm" onClick={()=>setDetailModal(ev)}>💬</button>
                      </div></td>
                    </tr>
                  ))}</tbody>
                </table></div>}
            </div>
          )}

          {/* ── CHECK IN ── */}
          {tab==='checkin'&&(
            <div className="checkin-container">
              <div className="checkin-card">
                <div className="checkin-hero"><div className="checkin-hero-icon">✅</div><h2>Event Check-in</h2><p>Enter IDs manually or paste your QR token</p></div>
                <div className="checkin-tabs">
                  <button className={`checkin-tab ${ciMode==='manual'?'active':''}`} onClick={()=>{setCiMode('manual');setCiResult(null);}}>🔢 Manual Entry</button>
                  <button className={`checkin-tab ${ciMode==='qr'?'active':''}`} onClick={()=>{setCiMode('qr');setCiResult(null);}}>📱 QR Token</button>
                </div>
                {ciMode==='manual'?(
                  <form onSubmit={checkIn}>
                    <div className="form-group"><label className="form-label">Student ID</label><input className="form-control" type="number" value={ciForm.student_id} onChange={e=>setCiForm({...ciForm,student_id:e.target.value})} required/></div>
                    <div className="form-group"><label className="form-label">Event ID</label><input className="form-control" type="number" value={ciForm.event_id} onChange={e=>setCiForm({...ciForm,event_id:e.target.value})} placeholder="Found in My Events table" required/></div>
                    <button className="btn btn-success" style={{width:'100%',padding:13,fontSize:15,borderRadius:'var(--r)'}}>Check In ✓</button>
                  </form>
                ):(
                  <div>
                    <div className="form-group">
                      <label className="form-label">QR Token (from your event pass)</label>
                      <input className="form-control" value={qrInput} onChange={e=>setQrInput(e.target.value)} placeholder="CM-12345-001-abcd1234" style={{fontFamily:'var(--mono)',letterSpacing:'0.04em'}}/>
                      <p className="form-hint">The code shown at the bottom of your QR Pass card</p>
                    </div>
                    <button className="btn btn-success" style={{width:'100%',padding:13,fontSize:15,borderRadius:'var(--r)'}} onClick={checkInQR}>Check In via QR ✓</button>
                  </div>
                )}
                {ciResult&&(
                  <div style={{marginTop:20}}>
                    {ciResult.ok?(
                      <div className="checkin-success">
                        <div className="big-check">🎉</div>
                        <h3>{ciResult.data.already_done?'Already checked in!':'Checked in!'}</h3>
                        <p>{ciResult.data.event_name}</p>
                        {!ciResult.data.already_done&&<><div className="pts">+{ciResult.data.points_earned} pts</div><p>Total: {ciResult.data.total_points} pts · Level {ciResult.data.level}</p></>}
                        {ciResult.data.badges?.length>0&&<div style={{marginTop:10}}>{ciResult.data.badges.slice(-1).map(b=><span key={b} className="badge badge-success" style={{fontSize:14,padding:'6px 14px'}}>{b}</span>)}</div>}
                      </div>
                    ):<div className="alert alert-error">{ciResult.msg}</div>}
                  </div>
                )}
                {myEvents.filter(e=>!e.interested_only&&!e.checked_in).length>0&&(
                  <div style={{marginTop:24,background:'var(--n-50)',borderRadius:'var(--r)',padding:16,border:'1px solid var(--n-200)'}}>
                    <p style={{fontWeight:700,fontSize:11,color:'var(--n-400)',textTransform:'uppercase',letterSpacing:'.07em',marginBottom:10}}>Your Pending Check-ins</p>
                    {myEvents.filter(e=>!e.interested_only&&!e.checked_in).map(e=>(
                      <div key={e.event_id} style={{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'10px 0',borderBottom:'1px solid var(--n-200)',fontSize:13}}>
                        <div><div style={{fontWeight:600}}>{e.event_name}</div><div style={{fontSize:11,color:'var(--n-400)'}}>{fmtShort(e.event_date)}</div></div>
                        <div style={{display:'flex',gap:8,alignItems:'center'}}>
                          <code style={{fontSize:11,color:'var(--p-600)',background:'var(--p-50)',padding:'3px 8px',borderRadius:5,fontFamily:'var(--mono)'}}>#{e.event_id}</code>
                          {e.qr_code&&<button className="btn btn-sm btn-ghost" onClick={()=>setQrModal(e)} style={{fontSize:11}}>📱 QR</button>}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ── RECOMMENDATIONS ── */}
          {tab==='recommendations'&&(
            <div>
              {analysis&&(
                <div className="rec-analysis">
                  <h3>🤖 Your Activity Intelligence</h3>
                  <div className="analysis-grid">
                    <div className="agrid-item"><strong>{analysis.activity_score}</strong><span>Activity Score</span></div>
                    <div className="agrid-item"><strong style={{color:'var(--a-400)'}}>{analysis.engagement_level?.split(' ')[0]}</strong><span>Engagement</span></div>
                    <div className="agrid-item"><strong>{analysis.total_registered}</strong><span>Registered</span></div>
                    <div className="agrid-item"><strong>{analysis.total_attended}</strong><span>Attended</span></div>
                    <div className="agrid-item"><strong>{analysis.attendance_percentage}%</strong><span>Attend Rate</span></div>
                  </div>
                  {analysis.top_categories?.length>0&&(
                    <div>
                      <p style={{fontSize:11,color:'rgba(186,230,253,.4)',textTransform:'uppercase',letterSpacing:'.07em',marginBottom:10}}>Interests learned from your activity</p>
                      <div className="top-cats">
                        {analysis.top_categories.map(c=>(
                          <div key={c.category} className="cat-chip">
                            <div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}>
                              <span style={{fontSize:13,fontWeight:700,color:'rgba(186,230,253,.9)'}}>{c.category}</span>
                              <span style={{fontSize:10,color:'rgba(186,230,253,.4)'}}>{c.count}× reg · {Math.round(c.rate*100)}% attended</span>
                            </div>
                            <div className="cat-chip-bar" style={{width:`${Math.max(20,c.rate*100)}%`}}/>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {analysis.total_registered===0&&<p style={{fontSize:13,color:'rgba(186,230,253,.5)',marginTop:12}}>🌱 Register and attend events — the AI will learn your preferences automatically!</p>}
                </div>
              )}
              <div className="sec-header">
                <h2>Recommended Events</h2>
                <button className="btn btn-ghost btn-sm" onClick={()=>studentAPI.getRecommendations().then(r=>{setRecs(r.data.recommendations||[]);setAnalysis(r.data.analysis);})}>🔄 Refresh</button>
              </div>
              {recs.length===0
                ?<div className="empty-state"><div className="empty-icon">🤖</div><h3>Building your profile</h3><p>Attend a few events and come back — recommendations improve with every event you join</p></div>
                :<div className="events-grid">
                  {recs.map(ev=>(
                    <div className="ecard" key={ev.id}>
                      <div className="ecard-top">
                        <div style={{display:'flex',justifyContent:'space-between',marginBottom:8,alignItems:'center'}}>
                          <span className="ecard-cat">{ev.category}</span>
                          <span className="rec-match">🤖 {Math.min(99,ev.match_percent||Math.round(ev.score*10))}% match</span>
                        </div>
                        <div className="ecard-name">{ev.name}</div>
                        <div className="ecard-desc">{ev.description}</div>
                      </div>
                      <div className="ecard-body">
                        <div className="ecard-meta">
                          {ev.event_date&&<div className="emeta">📅 {fmtShort(ev.event_date)}</div>}
                          {ev.location&&<div className="emeta">📍 {ev.location}</div>}
                          {ev.is_online&&<div className="emeta">🌐 Online</div>}
                          <div className="emeta">👥 {ev.spots_left} left</div>
                          <div className="emeta">⭐ +{ev.points_reward}pts</div>
                        </div>
                        {!isReg(ev.id)&&ev.spots_left>0
                          ?<button className="btn btn-primary btn-sm" onClick={()=>register(ev.id)}>Register</button>
                          :isReg(ev.id)?<span className="badge badge-success">✓ Registered</span>:<span className="badge badge-danger">Full</span>}
                      </div>
                    </div>
                  ))}
                </div>}
            </div>
          )}

          {/* ── LEADERBOARD ── */}
          {tab==='leaderboard'&&(
            <div>
              {leaderboard.slice(0,3).length>0&&(
                <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:16,marginBottom:24}}>
                  {leaderboard.slice(0,3).map((s,i)=>(
                    <div key={s.student_id} style={{background:['linear-gradient(135deg,#92400e,#d97706)','linear-gradient(135deg,#374151,#6b7280)','linear-gradient(135deg,#78350f,#b45309)'][i],borderRadius:'var(--r-xl)',padding:24,color:'white',textAlign:'center',boxShadow:'var(--sh)'}}>
                      <div style={{fontSize:36,marginBottom:8}}>{['🥇','🥈','🥉'][i]}</div>
                      <div style={{fontWeight:900,fontSize:16,fontFamily:'var(--font-display)',marginBottom:4}}>{s.name}</div>
                      <div style={{fontSize:12,opacity:.7,marginBottom:10}}>{s.department}</div>
                      <div style={{fontWeight:900,fontSize:32,fontFamily:'var(--font-display)',lineHeight:1}}>{s.points}</div>
                      <div style={{fontSize:11,opacity:.6,marginTop:4}}>points · Lv.{s.level}</div>
                      <div style={{marginTop:10,fontSize:18}}>{(s.badges||[]).slice(0,2).map(b=>b.split(' ')[0]).join(' ')}</div>
                    </div>
                  ))}
                </div>
              )}
              <div className="tbl-wrapper"><table>
                <thead><tr><th>Rank</th><th>Student</th><th>Points</th><th>Level</th><th>Attended</th><th>Badges</th></tr></thead>
                <tbody>{leaderboard.map(s=>(
                  <tr key={s.student_id} style={{background:s.student_id===user.student_id?'var(--p-50)':''}}>
                    <td><strong style={{color:s.rank<=3?'#d97706':'var(--n-700)',fontSize:15}}>#{s.rank}</strong>{s.student_id===user.student_id&&<span className="badge badge-primary" style={{marginLeft:6,fontSize:10}}>You</span>}</td>
                    <td><div style={{fontWeight:700}}>{s.name}</div><div style={{fontSize:11,color:'var(--n-400)'}}>{s.department}</div></td>
                    <td><strong style={{color:'var(--p-600)',fontSize:16,fontFamily:'var(--font-display)'}}>{s.points}</strong></td>
                    <td><span className="badge badge-primary">Lv.{s.level}</span></td>
                    <td>{s.total_attended}</td>
                    <td style={{fontSize:16}}>{(s.badges||[]).map(b=>b.split(' ')[0]).join(' ')||'—'}</td>
                  </tr>
                ))}</tbody>
              </table></div>
            </div>
          )}

          {/* ── CHAT ── */}
          {tab==='chat'&&<StudentChat user={{...user,...(profile||{})}}/>}

          {/* ── PROFILE ── */}
          {tab==='profile'&&profile&&(
            <div>
              <div className="profile-hero">
                <div className="profile-av-lg">{initials}</div>
                <div style={{flex:1}}>
                  <h2>{profile.name}</h2>
                  <p>📧 {profile.email} · 🏫 {profile.department} · 🆔 {profile.student_id}</p>
                  <div className="profile-chips">
                    <span className="pchip pchip-teal">⭐ {profile.points} Points</span>
                    <span className="pchip pchip-green">Level {profile.level}</span>
                    <span className="pchip pchip-gold">🏅 {profile.badges?.length||0} Badges</span>
                  </div>
                  <div className="badge-pills">
                    {(profile.badges||[]).map(b=><span key={b} className="badge-pill">{b}</span>)}
                    {!profile.badges?.length&&<span style={{fontSize:12,opacity:.4}}>Attend events to earn badges!</span>}
                  </div>
                </div>
              </div>
              <div style={{background:'white',borderRadius:'var(--r-lg)',border:'1px solid var(--n-200)',padding:'8px 20px',marginBottom:20}}>
                <div style={{display:'flex',alignItems:'center',gap:12,padding:'12px 0'}}>
                  <span style={{fontSize:12,color:'var(--n-400)',width:120,flexShrink:0}}>Level Progress</span>
                  <div style={{flex:1}}>
                    <div className="progress-bar"><div className="progress-fill" style={{width:`${profile.points%100}%`,background:'linear-gradient(90deg,var(--p-400),var(--a-400))'}}/></div>
                    <span style={{fontSize:11,color:'var(--n-400)',marginTop:4,display:'block'}}>{profile.points%100}/100 pts to Level {profile.level+1}</span>
                  </div>
                </div>
              </div>
              <ProfileEdit profile={profile} onSaved={load}/>
            </div>
          )}

          {/* ── NOTIFICATIONS ── */}
          {tab==='notifications'&&(
            <div>
              {notifs.length>0&&<div style={{display:'flex',justifyContent:'flex-end',marginBottom:12}}><button className="btn btn-ghost btn-sm" onClick={()=>studentAPI.markAllRead().then(()=>setNotifs(n=>n.map(x=>({...x,read:true}))))}>Mark all read</button></div>}
              <div className="notif-list">
                {notifs.length===0
                  ?<div className="empty-state"><div className="empty-icon">🔔</div><h3>All clear!</h3><p>No notifications yet</p></div>
                  :notifs.map(n=>(
                    <div key={n.id} className={`notif-item${!n.read?' unread':''}`} onClick={()=>!n.read&&studentAPI.markRead(n.id).then(()=>setNotifs(ns=>ns.map(x=>x.id===n.id?{...x,read:true}:x)))}>
                      <div className={`notif-ico ${n.type}`}>{n.type==='success'?'✅':n.type==='warning'?'⚠️':n.type==='error'?'🚨':'ℹ️'}</div>
                      <div className="notif-body"><strong>{n.title}</strong><p>{n.message}</p><time>{fmt(n.created_at)}</time></div>
                      {!n.read&&<div className="notif-dot"/>}
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>
      </main>

      {qrModal&&<QRModal studentId={user.student_id} eventId={qrModal.event_id} eventName={qrModal.event_name} onClose={()=>setQrModal(null)}/>}
      {reviewModal&&<ReviewModal ev={reviewModal} onClose={()=>setReviewModal(null)} onDone={load} showMsg={showMsg}/>}
      {detailModal&&<EventDetailModal ev={detailModal} onClose={()=>setDetailModal(null)}/>}
    </div>
  );
}
