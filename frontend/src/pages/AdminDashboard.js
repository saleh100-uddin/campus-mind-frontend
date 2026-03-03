import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { adminAPI, chatAPI, WS_URL, BASE_URL } from '../services/api';

const TABS = [
  { id:'dashboard',  icon:'📊', label:'Dashboard' },
  { id:'chat',       icon:'💬', label:'Live Chat' },
  { id:'students',   icon:'🎓', label:'Students' },
  { id:'organizers', icon:'📋', label:'Organizers' },
  { id:'pending',    icon:'⏳', label:'Pending Events' },
  { id:'approved',   icon:'✅', label:'Approved' },
  { id:'all_events', icon:'📁', label:'All Events' },
  { id:'email',      icon:'📧', label:'Email Test' },
];

function fmt(iso) { if (!iso) return '—'; return new Date(iso).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}); }
const SB = { pending:'badge-warning', approved:'badge-success', rejected:'badge-danger' };

/* ── Admin Live Chat ─────────────────────────────────────────── */
function AdminChat() {
  const [conversations, setConversations] = useState([]);  // [{student_id, student_name, messages, unread}]
  const [activeConv, setActiveConv] = useState(null);
  const [input, setInput] = useState('');
  const [connected, setConnected] = useState(false);
  const wsRef = useRef(null);
  const msgsEndRef = useRef(null);
  const token = localStorage.getItem('token');

  // Load all conversations (students who have chatted)
  const loadConversations = useCallback(async () => {
    try {
      const students = await adminAPI.getStudents();
      const convList = [];
      for (const s of (students.data.students || []).slice(0, 50)) {
        try {
          const r = await chatAPI.getHistory(s.student_id, 0);
          if (r.data.messages?.length > 0) {
            convList.push({
              student_id: s.student_id,
              student_name: s.name,
              department: s.department,
              email: s.email,
              messages: r.data.messages,
              unread: r.data.unread_count || 0,
              last_msg: r.data.messages[r.data.messages.length - 1],
            });
          }
        } catch {}
      }
      convList.sort((a, b) => new Date(b.last_msg?.created_at||0) - new Date(a.last_msg?.created_at||0));
      setConversations(convList);
      if (activeConv) {
        const updated = convList.find(c => c.student_id === activeConv.student_id);
        if (updated) setActiveConv(updated);
      }
    } catch {}
  }, [activeConv]);

  useEffect(() => { loadConversations(); }, []);

  // WebSocket for real-time
  useEffect(() => {
    if (!token) return;
    const ws = new WebSocket(`${WS_URL}/ws/chat/admin?token=${token}`);
    wsRef.current = ws;
    ws.onopen = () => setConnected(true);
    ws.onclose = () => setConnected(false);
    ws.onmessage = e => {
      try {
        const d = JSON.parse(e.data);
        if (d.type === 'message') {
          setConversations(prev => {
            const idx = prev.findIndex(c => c.student_id === d.student_id);
            if (idx >= 0) {
              const updated = [...prev];
              const conv = {...updated[idx]};
              const exists = conv.messages.find(m => m.id === d.id);
              if (!exists) conv.messages = [...conv.messages, d];
              if (d.sender_role === 'student') conv.unread = (conv.unread || 0) + 1;
              conv.last_msg = d;
              updated[idx] = conv;
              return updated.sort((a, b) => new Date(b.last_msg?.created_at||0) - new Date(a.last_msg?.created_at||0));
            } else {
              // New conversation
              loadConversations();
              return prev;
            }
          });
          // Update active conversation if it's the same student
          setActiveConv(prev => {
            if (prev && prev.student_id === d.student_id) {
              const exists = prev.messages.find(m => m.id === d.id);
              if (!exists) return {...prev, messages: [...prev.messages, d]};
            }
            return prev;
          });
        }
      } catch {}
    };
    return () => { try { ws.close(); } catch {} };
  }, [token]);

  useEffect(() => { msgsEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [activeConv?.messages]);

  const openConv = (conv) => {
    setActiveConv(conv);
    // Mark as read
    setConversations(prev => prev.map(c => c.student_id === conv.student_id ? {...c, unread: 0} : c));
  };

  const sendMsg = () => {
    const text = input.trim();
    if (!text || !activeConv) return;
    if (connected && wsRef.current?.readyState === 1) {
      wsRef.current.send(JSON.stringify({ type: 'message', student_id: activeConv.student_id, message: text }));
      setInput('');
    } else {
      chatAPI.sendRest({ student_id: activeConv.student_id, sender_role: 'admin', message: text })
        .then(() => loadConversations())
        .catch(() => {});
      setInput('');
    }
  };

  const sendPassword = () => {
    if (!activeConv) return;
    if (connected && wsRef.current?.readyState === 1) {
      wsRef.current.send(JSON.stringify({ type: 'send_password', student_id: activeConv.student_id }));
    } else {
      chatAPI.sendPasswordViaRest(activeConv.student_id).then(() => loadConversations()).catch(() => {});
    }
  };

  const fmtTime = iso => {
    if (!iso) return '';
    const d = new Date(iso);
    const now = new Date();
    if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
  };

  const totalUnread = conversations.reduce((a, c) => a + (c.unread || 0), 0);

  return (
    <div className="chat-container">
      {/* Conversations sidebar */}
      <div className="chat-sidebar">
        <div className="chat-sidebar-header">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <h3>Student Conversations</h3>
              <p>{conversations.length} chats · {totalUnread > 0 ? `${totalUnread} unread` : 'all read'}</p>
            </div>
            <span className={`ws-status ${connected ? 'ws-connected' : 'ws-disconnected'}`}>{connected ? 'Live' : 'Off'}</span>
          </div>
          <button className="btn btn-ghost btn-sm" style={{ marginTop: 10, width: '100%', fontSize: 11 }} onClick={loadConversations}>🔄 Refresh</button>
        </div>
        <div className="chat-conv-list">
          {conversations.length === 0 && (
            <div style={{ padding: 24, textAlign: 'center', color: 'var(--n-400)', fontSize: 13 }}>
              <div style={{ fontSize: 32, marginBottom: 8 }}>💬</div>
              No student messages yet.<br/>Students can chat from their Support Chat tab.
            </div>
          )}
          {conversations.map(conv => {
            const isPwdReq = conv.messages.some(m => m.is_pwd_request && m.sender_role === 'student');
            const lastText = conv.last_msg?.message || '';
            const initials = conv.student_name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
            return (
              <div key={conv.student_id} className={`chat-conv-item ${activeConv?.student_id === conv.student_id ? 'active' : ''}`} onClick={() => openConv(conv)}>
                <div className="chat-conv-av">{initials}</div>
                <div className="chat-conv-info">
                  <strong>{conv.student_name}</strong>
                  <span>{lastText.length > 45 ? lastText.slice(0, 45) + '...' : lastText}</span>
                </div>
                <div className="chat-conv-meta">
                  <span style={{ fontSize: 10, color: 'var(--n-300)' }}>{fmtTime(conv.last_msg?.created_at)}</span>
                  {conv.unread > 0 && <span className="chat-unread-dot" />}
                  {isPwdReq && <span className="chat-pwd-badge">🔑 pwd</span>}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Chat area */}
      {!activeConv ? (
        <div className="chat-empty" style={{ flex: 1 }}>
          <div style={{ fontSize: 60 }}>💬</div>
          <h3>Select a conversation</h3>
          <p>Click a student on the left to view and reply to their messages. You can also send their password directly from the chat.</p>
        </div>
      ) : (
        <div className="chat-main">
          <div className="chat-main-header">
            <div>
              <h3>{activeConv.student_name}</h3>
              <p>#{activeConv.student_id} · {activeConv.department} · {activeConv.email}</p>
            </div>
            <button className="chat-pwd-btn" onClick={sendPassword} title="Send password to student via chat + email">
              🔑 Send Password
            </button>
          </div>

          <div className="chat-messages">
            {activeConv.messages.map((m, i) => {
              const isAdmin = m.sender_role === 'admin';
              return (
                <div key={m.id || i} className={`chat-msg ${isAdmin ? 'from-me' : 'from-them'}`}>
                  <div className={`chat-msg-av ${isAdmin ? 'admin-av' : ''}`}>{isAdmin ? 'A' : activeConv.student_name[0]}</div>
                  <div className="chat-bubble-wrap">
                    {!isAdmin && <span className="chat-sender">{activeConv.student_name}</span>}
                    <div className={`chat-bubble ${m.is_pwd_request ? 'pwd-req' : ''}`}>
                      {m.is_pwd_request && <span style={{ display: 'block', fontSize: 11, marginBottom: 4, opacity: 0.7 }}>🔑 Password Request</span>}
                      {m.message}
                    </div>
                    <span className="chat-msg-time">{fmtTime(m.created_at)}</span>
                  </div>
                </div>
              );
            })}
            <div ref={msgsEndRef} />
          </div>

          <div className="chat-input-area">
            <textarea
              className="form-control"
              placeholder="Reply to student... (Enter to send)"
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMsg(); } }}
              style={{ resize: 'none', minHeight: 42, maxHeight: 120 }}
            />
            <button className="btn btn-primary btn-sm" onClick={sendMsg} disabled={!input.trim()}>Send ↑</button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ── Email Test Panel ─────────────────────────────────────────── */
function EmailTestPanel() {
  const [status, setStatus]   = useState(null);
  const [toEmail, setToEmail] = useState('');
  const [type, setType]       = useState('registration');
  const [loading, setLoading] = useState(false);
  const [result, setResult]   = useState(null);
  const [checking, setChecking] = useState(true);

  const token = localStorage.getItem('token');

  // Load email status on mount
  useEffect(() => {
    fetch(`http://localhost:8000/api/admin/email/status`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then(r => r.json())
      .then(d => { setStatus(d); setChecking(false); })
      .catch(() => setChecking(false));
  }, []);

  const sendTest = async () => {
    if (!toEmail || !toEmail.includes('@')) { alert('Enter a valid email address'); return; }
    setLoading(true); setResult(null);
    try {
      const res = await fetch(`http://localhost:8000/api/admin/email/test`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ to_email: toEmail, type })
      });
      const data = await res.json();
      setResult(data);
    } catch(e) { setResult({ success: false, message: 'Network error: ' + e.message }); }
    setLoading(false);
  };

  const EMAIL_TYPES = [
    { value:'registration', label:'🎟️ Registration Confirmed' },
    { value:'checkin',      label:'✅ Check-in Receipt' },
    { value:'waitlist',     label:'⏳ Added to Waitlist' },
    { value:'promoted',     label:'🎉 Waitlist Promoted' },
    { value:'approved',     label:'✅ Event Approved (Organizer)' },
    { value:'rejected',     label:'❌ Event Rejected (Organizer)' },
    { value:'reminder',     label:'⏰ 24h Event Reminder' },
    { value:'review',       label:'⭐ Review Thank-you' },
    { value:'password',     label:'🔑 Password Recovery' },
    { value:'all',          label:'📦 All 9 Emails at Once' },
  ];

  if (checking) return <div className="loading"><div className="spinner"/>Checking email config...</div>;

  return (
    <div style={{maxWidth:680}}>

      {/* Status Card */}
      <div style={{
        background: status?.enabled ? '#f0fdf4' : '#fff7ed',
        border: `1px solid ${status?.enabled ? '#bbf7d0' : '#fed7aa'}`,
        borderRadius: 12, padding: '18px 22px', marginBottom: 24
      }}>
        <div style={{display:'flex', alignItems:'center', gap:12, marginBottom: status?.enabled ? 0 : 14}}>
          <span style={{fontSize:28}}>{status?.enabled ? '✅' : '⚠️'}</span>
          <div>
            <div style={{fontWeight:800, fontSize:15, color: status?.enabled ? '#166534' : '#9a3412'}}>
              {status?.enabled ? 'Email is LIVE — real emails will be sent' : 'Email is in MOCK mode — no real emails sent'}
            </div>
            {status?.enabled && (
              <div style={{fontSize:12, color:'#16a34a', marginTop:3}}>
                Sending from: <strong>{status.sender}</strong> via {status.smtp_server}:{status.smtp_port}
              </div>
            )}
          </div>
        </div>

        {!status?.enabled && status?.instructions && (
          <div>
            <div style={{fontWeight:700, fontSize:12, color:'#9a3412', marginBottom:8, textTransform:'uppercase', letterSpacing:'.05em'}}>
              How to enable real emails — do these steps:
            </div>
            {status.instructions.map((s, i) => (
              <div key={i} style={{display:'flex', gap:10, marginBottom:6, alignItems:'flex-start'}}>
                <span style={{
                  background:'#f59e0b', color:'#fff', borderRadius:'50%',
                  width:20, height:20, display:'flex', alignItems:'center', justifyContent:'center',
                  fontSize:11, fontWeight:800, flexShrink:0, marginTop:1
                }}>{i+1}</span>
                <span style={{fontSize:13, color:'#78350f', lineHeight:1.5}}>{s}</span>
              </div>
            ))}
            <div style={{marginTop:12, background:'#fef3c7', borderRadius:8, padding:'10px 14px', fontSize:12, color:'#92400e'}}>
              💡 After saving .env, restart uvicorn and reload this page. The status will turn green.
            </div>
          </div>
        )}
      </div>

      {/* Test Form */}
      <div style={{background:'#fff', border:'1px solid #e2e8f0', borderRadius:12, padding:'22px 24px'}}>
        <h3 style={{margin:'0 0 18px', fontSize:16, fontWeight:800, color:'#0f172a'}}>
          📧 Send Test Email
        </h3>

        <div style={{marginBottom:14}}>
          <label style={{fontSize:12, fontWeight:700, color:'#475569', display:'block', marginBottom:6, textTransform:'uppercase', letterSpacing:'.05em'}}>
            Recipient Email Address
          </label>
          <input
            className="form-control"
            type="email"
            placeholder="your_real_email@gmail.com"
            value={toEmail}
            onChange={e => setToEmail(e.target.value)}
            style={{fontSize:14}}
          />
          <div style={{fontSize:11, color:'#94a3b8', marginTop:4}}>Enter any real email address — the test email will land in that inbox</div>
        </div>

        <div style={{marginBottom:20}}>
          <label style={{fontSize:12, fontWeight:700, color:'#475569', display:'block', marginBottom:6, textTransform:'uppercase', letterSpacing:'.05em'}}>
            Email Type to Test
          </label>
          <div style={{display:'grid', gridTemplateColumns:'1fr 1fr', gap:8}}>
            {EMAIL_TYPES.map(t => (
              <label key={t.value} style={{
                display:'flex', alignItems:'center', gap:9, padding:'9px 12px',
                borderRadius:8, cursor:'pointer',
                border: type===t.value ? '2px solid #0ea5e9' : '1.5px solid #e2e8f0',
                background: type===t.value ? '#eff6ff' : '#f8fafc',
                transition:'all .12s'
              }}>
                <input
                  type="radio" name="emailtype" value={t.value}
                  checked={type===t.value} onChange={() => setType(t.value)}
                  style={{accentColor:'#0ea5e9', flexShrink:0}}
                />
                <span style={{fontSize:12.5, color: type===t.value ? '#0369a1' : '#475569', fontWeight: type===t.value ? 700 : 400}}>
                  {t.label}
                </span>
              </label>
            ))}
          </div>
        </div>

        <button
          className="btn btn-primary"
          onClick={sendTest}
          disabled={loading || !toEmail}
          style={{width:'100%', padding:'12px', fontSize:14, fontWeight:700}}
        >
          {loading ? '⏳ Sending...' : status?.enabled ? '🚀 Send Live Email Now' : '📋 Send Mock (Terminal Log)'}
        </button>
      </div>

      {/* Result */}
      {result && (
        <div style={{
          marginTop:16, borderRadius:12, padding:'18px 22px',
          background: result.success ? '#f0fdf4' : '#fff1f2',
          border: `1px solid ${result.success ? '#bbf7d0' : '#fecdd3'}`
        }}>
          <div style={{fontWeight:800, fontSize:15, color: result.success ? '#166534' : '#9f1239', marginBottom:10}}>
            {result.success ? '✅ All emails sent successfully!' : `❌ ${result.message}`}
          </div>
          {result.mode === 'mock' && (
            <div style={{fontSize:13, color:'#92400e', background:'#fff7ed', borderRadius:8, padding:'10px 14px'}}>
              ℹ️ Mock mode — check your uvicorn terminal to see the email log. Enable real emails using the setup steps above.
            </div>
          )}
          {result.results && (
            <div style={{display:'flex', flexDirection:'column', gap:6, marginTop:8}}>
              {Object.entries(result.results).map(([key, val]) => (
                <div key={key} style={{display:'flex', justifyContent:'space-between', alignItems:'center',
                  background:'#fff', borderRadius:7, padding:'7px 12px', border:'1px solid #e2e8f0'}}>
                  <span style={{fontSize:13, color:'#475569', fontWeight:500}}>{key.replace(/_/g,' ')}</span>
                  <span style={{fontSize:13, fontWeight:700, color: val.includes('✅') ? '#16a34a' : '#dc2626'}}>{val}</span>
                </div>
              ))}
            </div>
          )}
          {result.to && result.success && (
            <div style={{fontSize:12, color:'#16a34a', marginTop:10}}>
              📥 Check inbox: <strong>{result.to}</strong>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ── Main Admin Dashboard ─────────────────────────────────────── */
export default function AdminDashboard() {
  const navigate = useNavigate();
  const [tab, setTab] = useState('dashboard');
  const [stats, setStats] = useState(null);
  const [students, setStudents] = useState([]);
  const [organizers, setOrganizers] = useState([]);
  const [pending, setPending] = useState([]);
  const [approved, setApproved] = useState([]);
  const [allEvents, setAllEvents] = useState([]);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState({ type:'', text:'' });
  const [rejectModal, setRejectModal] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [search, setSearch] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [chatUnread, setChatUnread] = useState(0);

  const showMsg = (t, m) => { setMsg({ type:t, text:m }); setTimeout(() => setMsg({ type:'', text:'' }), 5000); };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [s, st, or, pe, ae, all] = await Promise.all([
        adminAPI.getDashboard(), adminAPI.getStudents(), adminAPI.getOrganizers(),
        adminAPI.getPendingEvents(), adminAPI.getApprovedEvents(), adminAPI.getAllEvents()
      ]);
      setStats(s.data); setStudents(st.data.students||[]);
      setOrganizers(or.data.organizers||[]); setPending(pe.data.events||[]);
      setApproved(ae.data.events||[]); setAllEvents(all.data.events||[]);
    } catch { showMsg('error', 'Load failed'); } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const approve = async id => {
    try { await adminAPI.approveEvent({ event_id:id, approved:true }); showMsg('success','✓ Event approved!'); load(); }
    catch (err) { showMsg('error', err.response?.data?.detail||'Failed'); }
  };

  const reject = async () => {
    if (!rejectReason.trim()) return;
    try { await adminAPI.approveEvent({ event_id:rejectModal, approved:false, rejection_reason:rejectReason }); showMsg('success','Event rejected'); setRejectModal(null); setRejectReason(''); load(); }
    catch (err) { showMsg('error', err.response?.data?.detail||'Failed'); }
  };

  const logout = () => { localStorage.clear(); navigate('/'); };
  const filt = arr => arr.filter(item => !search || Object.values(item).some(v => String(v).toLowerCase().includes(search.toLowerCase())));

  return (
    <div className="dashboard">
      <aside className="sidebar">
        <div className="sidebar-logo">
          <div className="sidebar-brand">
            <div className="sidebar-mark" style={{ background:'linear-gradient(135deg,#ef4444,#f97316)' }}>CM</div>
            <span className="sidebar-name">Campus Mind</span>
          </div>
          <div className="sidebar-role">Admin Control Panel</div>
        </div>
        <nav className="sidebar-nav">
          {TABS.map(t => (
            <button key={t.id} className={`nav-item${tab===t.id?' active':''}`} onClick={() => setTab(t.id)}>
              <span className="nav-icon">{t.icon}</span>{t.label}
              {t.id==='pending' && pending.length>0 && <span className="nav-badge">{pending.length}</span>}
              {t.id==='chat' && chatUnread>0 && <span className="nav-badge">{chatUnread}</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div className="user-tile">
            <div className="user-av" style={{ background:'linear-gradient(135deg,#ef4444,#f97316)' }}>A</div>
            <div className="user-info"><strong>Administrator</strong><span>admin@gmail.com</span></div>
          </div>
          <button className="logout-btn" onClick={logout}>🚪 Logout</button>
        </div>
      </aside>

      <main className="main-content">
        <div className="topbar">
          <div className="topbar-left"><h1>{TABS.find(t=>t.id===tab)?.label}</h1><p>Campus Mind Admin Panel</p></div>
          <div className="topbar-right">
            {msg.text && <div className={`alert alert-${msg.type==='error'?'error':'success'}`} style={{marginBottom:0,fontSize:12}}>{msg.text}</div>}
            <button className="btn btn-ghost btn-sm" onClick={load}>🔄 Refresh</button>
          </div>
        </div>

        <div className="content-area">
          {loading && tab!=='chat' && <div className="loading"><div className="spinner"/>Loading...</div>}

          {/* DASHBOARD */}
          {tab==='dashboard' && stats && !loading && (
            <div>
              <div className="stats-row">
                {[
                  { c:'#0ea5e9', i:'🎓', v:stats.total_students,       l:'Students' },
                  { c:'#8b5cf6', i:'📋', v:stats.total_organizers,      l:'Organizers' },
                  { c:'#10b981', i:'🎭', v:stats.total_events,          l:'Total Events' },
                  { c:'#f59e0b', i:'⏳', v:stats.pending_events,        l:'Pending Review' },
                  { c:'#22c55e', i:'✅', v:stats.approved_events,       l:'Approved' },
                  { c:'#ef4444', i:'❌', v:stats.rejected_events,       l:'Rejected' },
                  { c:'#6366f1', i:'📝', v:stats.total_registrations,   l:'Registrations' },
                  { c:'#14b8a6', i:'✓',  v:stats.total_checkins,        l:'Check-ins' },
                  { c:'#f97316', i:'⏳', v:stats.total_waitlists,       l:'Waitlisted' },
                  { c:'#d946ef', i:'⭐', v:stats.total_reviews,         l:'Reviews' },
                ].map(s=>(
                  <div className="scard" key={s.l}>
                    <div className="scard-accent" style={{ background:s.c }}/>
                    <div className="icon">{s.i}</div><div className="value">{s.v}</div><div className="label">{s.l}</div>
                  </div>
                ))}
              </div>

              {pending.length>0&&(
                <div>
                  <div className="sec-header"><h2>⏳ Pending Approval ({pending.length})</h2><button className="btn btn-ghost btn-sm" onClick={()=>setTab('pending')}>View All →</button></div>
                  {pending.slice(0,3).map(ev=>(
                    <div className="pending-ecard" key={ev.id}>
                      <div className="pending-ecard-head">
                        <div style={{flex:1}}>
                          <div style={{display:'flex',gap:8,marginBottom:10,flexWrap:'wrap'}}>
                            <span className="badge badge-warning">Pending</span>
                            <span className="badge badge-primary">{ev.category}</span>
                            {ev.is_online&&<span className="badge badge-teal">Online</span>}
                          </div>
                          <h3>{ev.name}</h3>
                          <p style={{fontSize:13,color:'var(--n-400)',margin:'8px 0 0',lineHeight:1.5}}>{ev.description?.slice(0,160)}...</p>
                          <div className="pending-meta">
                            <span>👤 <strong>{ev.organizer_name}</strong></span>
                            <span>📅 {fmt(ev.event_date)}</span>
                            <span>👥 Cap: {ev.capacity}</span>
                            {ev.location&&<span>📍 {ev.location}</span>}
                          </div>
                        </div>
                        <div className="pending-ecard-btns">
                          <button className="btn btn-success btn-sm" onClick={()=>approve(ev.id)}>✓ Approve</button>
                          <button className="btn btn-danger btn-sm" onClick={()=>setRejectModal(ev.id)}>✗ Reject</button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* LIVE CHAT */}
          {tab==='chat' && <AdminChat/>}

          {/* STUDENTS */}
          {tab==='students' && !loading && (
            <div>
              <div style={{display:'flex',gap:10,marginBottom:16,flexWrap:'wrap',alignItems:'center'}}>
                <input className="form-control" placeholder="🔍 Search students..." value={search} onChange={e=>setSearch(e.target.value)} style={{flex:'1 1 200px',minWidth:0}}/>
                <button className={`btn btn-sm ${showPwd?'btn-amber':'btn-ghost'}`} onClick={()=>setShowPwd(!showPwd)}>{showPwd?'🙈 Hide Passwords':'👁 Show Passwords'}</button>
                <span style={{fontSize:13,color:'var(--n-400)'}}>{students.length} total</span>
              </div>
              {showPwd&&<div className="alert alert-warning" style={{marginBottom:14}}>⚠️ Password visibility enabled — admin only. Handle carefully.</div>}
              <div className="tbl-wrapper"><table>
                <thead><tr><th>ID</th><th>Name</th><th>Email</th>{showPwd&&<th>Password</th>}<th>Dept</th><th>Points/Level</th><th>Badges</th><th>Status</th></tr></thead>
                <tbody>
                  {filt(students).map(s=>(
                    <tr key={s.student_id}>
                      <td><code style={{fontSize:11,fontFamily:'var(--mono)'}}>#{s.student_id}</code></td>
                      <td><strong>{s.name}</strong></td>
                      <td style={{fontSize:12,color:'var(--n-400)'}}>{s.email}</td>
                      {showPwd&&<td><code style={{fontSize:11,background:'var(--w-100)',padding:'2px 8px',borderRadius:5,color:'var(--w-600)',fontFamily:'var(--mono)'}}>{s.password}</code></td>}
                      <td style={{fontSize:13}}>{s.department}</td>
                      <td><div style={{fontWeight:800,color:'var(--p-600)',fontFamily:'var(--font-display)'}}>{s.points}</div><div style={{fontSize:10,color:'var(--n-400)'}}>Lv.{s.level}</div></td>
                      <td style={{fontSize:15}}>{(s.badges||[]).map(b=>b.split(' ')[0]).join(' ')||'—'}</td>
                      <td><span className={`badge ${s.is_active?'badge-success':'badge-danger'}`}>{s.is_active?'Active':'Inactive'}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            </div>
          )}

          {/* ORGANIZERS */}
          {tab==='organizers' && !loading && (
            <div>
              <div style={{display:'flex',gap:10,marginBottom:16,flexWrap:'wrap',alignItems:'center'}}>
                <input className="form-control" placeholder="🔍 Search organizers..." value={search} onChange={e=>setSearch(e.target.value)} style={{flex:'1 1 200px',minWidth:0}}/>
                <button className={`btn btn-sm ${showPwd?'btn-amber':'btn-ghost'}`} onClick={()=>setShowPwd(!showPwd)}>{showPwd?'🙈 Hide':'👁 Show Passwords'}</button>
              </div>
              {showPwd&&<div className="alert alert-warning" style={{marginBottom:14}}>⚠️ Showing passwords</div>}
              <div className="tbl-wrapper"><table>
                <thead><tr><th>Name</th><th>Email</th>{showPwd&&<th>Password</th>}<th>Organization</th><th>Events</th><th>Status</th></tr></thead>
                <tbody>
                  {filt(organizers).map(o=>(
                    <tr key={o.id}>
                      <td><strong>{o.name}</strong></td>
                      <td style={{fontSize:12,color:'var(--n-400)'}}>{o.email}</td>
                      {showPwd&&<td><code style={{fontSize:11,background:'var(--w-100)',padding:'2px 8px',borderRadius:5,color:'var(--w-600)',fontFamily:'var(--mono)'}}>{o.password}</code></td>}
                      <td>{o.organization}</td>
                      <td><strong>{o.events_created}</strong></td>
                      <td><span className={`badge ${o.is_active?'badge-success':'badge-danger'}`}>{o.is_active?'Active':'Inactive'}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            </div>
          )}

          {/* PENDING */}
          {tab==='pending' && !loading && (
            <div>
              {pending.length===0
                ?<div className="empty-state"><div className="empty-icon">✅</div><h3>All caught up!</h3><p>No events awaiting review</p></div>
                :pending.map(ev=>(
                  <div className="pending-ecard" key={ev.id}>
                    <div className="pending-ecard-head">
                      <div style={{flex:1}}>
                        <div style={{display:'flex',gap:8,marginBottom:12,flexWrap:'wrap'}}>
                          <span className="badge badge-warning">⏳ Pending</span>
                          <span className="badge badge-primary">{ev.category}</span>
                          {ev.is_online&&<span className="badge badge-teal">🌐 Online</span>}
                          <span style={{fontSize:11,color:'var(--n-300)'}}>#{ev.id}</span>
                        </div>
                        <h3 style={{marginBottom:8}}>{ev.name}</h3>
                        <p style={{fontSize:13.5,color:'var(--n-600)',lineHeight:1.6,marginBottom:0}}>{ev.description}</p>
                        <div className="pending-meta">
                          <span>👤 <strong>{ev.organizer_name}</strong> ({ev.organizer_email})</span>
                          <span>📅 {fmt(ev.event_date)}</span>
                          <span>👥 {ev.capacity}</span>
                          {ev.location&&<span>📍 {ev.location}</span>}
                        </div>
                      </div>
                      <div className="pending-ecard-btns">
                        <button className="btn btn-success" onClick={()=>approve(ev.id)}>✓ Approve</button>
                        <button className="btn btn-danger" onClick={()=>setRejectModal(ev.id)}>✗ Reject</button>
                      </div>
                    </div>
                  </div>
                ))}
            </div>
          )}

          {/* APPROVED */}
          {tab==='approved' && !loading && (
            <div>
              <div style={{marginBottom:14,color:'var(--n-400)',fontSize:13}}>{approved.length} approved events</div>
              <div className="tbl-wrapper"><table>
                <thead><tr><th>#</th><th>Event</th><th>Organizer</th><th>Date</th><th>Capacity</th><th>Status</th></tr></thead>
                <tbody>
                  {approved.map(ev=>(
                    <tr key={ev.id}>
                      <td style={{color:'var(--n-300)',fontSize:12}}>#{ev.id}</td>
                      <td><strong>{ev.name}</strong><br/><span className="badge badge-primary" style={{fontSize:10,marginTop:3}}>{ev.category}</span></td>
                      <td style={{fontSize:13,color:'var(--n-400)'}}>{ev.organizer_name}</td>
                      <td style={{fontSize:12,color:'var(--n-400)'}}>{fmt(ev.event_date)}</td>
                      <td>
                        <strong>{ev.registered_count}</strong><span style={{color:'var(--n-300)'}}>/{ev.capacity}</span>
                        <div className="progress-bar" style={{marginTop:4,width:80}}>
                          <div className="progress-fill" style={{width:`${Math.min(100,(ev.registered_count/ev.capacity)*100)}%`,background:'linear-gradient(90deg,var(--p-400),var(--a-400))'}}/>
                        </div>
                      </td>
                      <td>{ev.is_past?<span className="badge badge-gray">Past</span>:<span className="badge badge-success">Active</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            </div>
          )}

          {/* ALL EVENTS */}
          {tab==='all_events' && !loading && (
            <div>
              <div style={{display:'flex',gap:10,marginBottom:16,alignItems:'center'}}>
                <input className="form-control" placeholder="🔍 Search events..." value={search} onChange={e=>setSearch(e.target.value)} style={{flex:'1 1 200px'}}/>
                <span style={{fontSize:13,color:'var(--n-400)'}}>{allEvents.length} total</span>
              </div>
              <div className="tbl-wrapper"><table>
                <thead><tr><th>#</th><th>Event</th><th>Organizer</th><th>Date</th><th>Reg.</th><th>Status</th></tr></thead>
                <tbody>
                  {filt(allEvents).map(ev=>(
                    <tr key={ev.id}>
                      <td style={{color:'var(--n-300)',fontSize:12}}>#{ev.id}</td>
                      <td>
                        <strong>{ev.name}</strong>
                        {ev.rejection_reason&&<div style={{fontSize:11,color:'var(--d-500)',marginTop:2}}>↳ {ev.rejection_reason}</div>}
                        <br/><span className="badge badge-primary" style={{fontSize:10}}>{ev.category}</span>
                      </td>
                      <td style={{fontSize:13,color:'var(--n-400)'}}>{ev.organizer_name}</td>
                      <td style={{fontSize:12,color:'var(--n-400)'}}>{fmt(ev.event_date)}</td>
                      <td>{ev.registered_count}/{ev.capacity}</td>
                      <td><span className={`badge ${SB[ev.status]}`}>{ev.status.charAt(0).toUpperCase()+ev.status.slice(1)}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            </div>
          )}
          {tab==='email' && <EmailTestPanel />}
        </div>
      {rejectModal&&(
        <div className="modal-overlay" onClick={()=>setRejectModal(null)}>
          <div className="modal" onClick={e=>e.stopPropagation()}>
            <h2>Reject Event</h2>
            <p style={{color:'var(--n-400)',fontSize:13,marginBottom:20}}>Provide a reason — the organizer will see this.</p>
            <div className="form-group"><label className="form-label">Reason *</label>
              <textarea className="form-control" rows={4} placeholder="Why doesn't this meet requirements?" value={rejectReason} onChange={e=>setRejectReason(e.target.value)}/></div>
            <div className="modal-actions">
              <button className="btn btn-ghost btn-sm" onClick={()=>{setRejectModal(null);setRejectReason('');}}>Cancel</button>
              <button className="btn btn-danger btn-sm" onClick={reject} disabled={!rejectReason.trim()}>Reject Event</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
