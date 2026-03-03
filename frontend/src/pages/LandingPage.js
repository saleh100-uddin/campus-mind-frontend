import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { chatAPI, WS_URL } from '../services/api';
import './LandingPage.css';

/* ── Live Chat Widget ──────────────────────────────────────── */
function ChatWidget() {
  const navigate = useNavigate();
  const [open, setOpen]         = useState(false);
  const [guestName, setGuestName] = useState('');
  const [nameSet, setNameSet]   = useState(false);
  const [input, setInput]       = useState('');
  const [connected, setConnected] = useState(false);
  const [adminOnline, setAdminOnline] = useState(false);
  const [unread, setUnread]     = useState(1);
  const [studentId, setStudentId] = useState(null);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [messages, setMessages] = useState([
    { id: 0, sender_role: 'admin', message: "👋 Hi! Welcome to Campus Mind. Ask me anything — no account needed.", created_at: new Date().toISOString() }
  ]);
  const wsRef      = useRef(null);
  const bottomRef  = useRef(null);

  useEffect(() => {
    const token   = localStorage.getItem('token');
    const userStr = localStorage.getItem('user');
    if (token && userStr) {
      try {
        const u = JSON.parse(userStr);
        if (u.student_id) { setStudentId(u.student_id); setIsLoggedIn(true); setNameSet(true); }
      } catch {}
    }
  }, []);

  useEffect(() => {
    if (!open || !isLoggedIn || !studentId) return;
    const token = localStorage.getItem('token');
    setUnread(0);
    chatAPI.getHistory(studentId, 0).then(r => {
      const hist = r.data.messages || [];
      if (hist.length > 0) setMessages(hist);
      setAdminOnline(r.data.admin_online || false);
    }).catch(() => {});
    const ws = new WebSocket(`${WS_URL}/ws/chat/student/${studentId}?token=${token}`);
    wsRef.current = ws;
    ws.onopen  = () => setConnected(true);
    ws.onclose = () => setConnected(false);
    ws.onmessage = e => {
      try {
        const d = JSON.parse(e.data);
        if (d.type === 'status') setAdminOnline(d.admin_online);
        else if (d.type === 'message') {
          setMessages(prev => prev.find(m => m.id === d.id) ? prev : [...prev, d]);
          if (!open) setUnread(u => u + 1);
        }
      } catch {}
    };
    return () => { try { ws.close(); } catch {} };
  }, [open, isLoggedIn, studentId]);

  useEffect(() => {
    if (open) setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
  }, [messages, open]);

  const sendLoggedIn = useCallback(async (isPwd = false) => {
    const text = isPwd ? '🔑 I forgot my password. Can you help?' : input.trim();
    if (!text) return;
    setMessages(prev => [...prev, { id: Date.now(), sender_role: 'student', message: text, is_pwd_request: isPwd, created_at: new Date().toISOString() }]);
    const payload = { type: 'message', message: text, is_pwd_request: isPwd };
    if (connected && wsRef.current?.readyState === 1) wsRef.current.send(JSON.stringify(payload));
    else { try { await chatAPI.sendRest({ student_id: studentId, sender_role: 'student', message: text, is_pwd_request: isPwd }); } catch {} }
    if (!isPwd) setInput('');
  }, [input, connected, studentId]);

  const sendGuest = useCallback(async () => {
    const text = input.trim();
    if (!text) return;
    setMessages(prev => [...prev, { id: Date.now(), sender_role: 'student', message: text, created_at: new Date().toISOString() }]);
    setInput('');
    const replies = [
      "Thanks for reaching out! For account-specific help, please register so I can assist you fully.",
      "Great question! Once you register, you'll get AI-matched events, QR check-in passes, and points.",
      "I'd love to help with that! If you have an account, sign in and message me from your dashboard.",
      "For password help, sign in first and use the 🔑 button in your support chat.",
    ];
    setTimeout(() => {
      setMessages(prev => [...prev, { id: Date.now() + 1, sender_role: 'admin', message: replies[Math.floor(Math.random() * replies.length)], created_at: new Date().toISOString() }]);
    }, 800);
  }, [input]);

  return (
    <>
      <button className="chat-widget-trigger" onClick={() => { setOpen(o => !o); setUnread(0); }}>
        {open ? '✕' : '💬'}
        {!open && unread > 0 && <span className="unread-dot">{unread}</span>}
      </button>

      {open && (
        <div className="chat-widget-panel">
          <div className="cwp-header">
            <div className="cwp-header-left">
              <div className="cwp-av">🎓</div>
              <div>
                <div className="cwp-title">Campus Mind Support</div>
                <div className="cwp-sub">
                  <span className="cwp-online-dot" />
                  {isLoggedIn ? (adminOnline ? 'Admin online' : 'Leave a message') : 'No login needed'}
                </div>
              </div>
            </div>
            <button className="cwp-close" onClick={() => setOpen(false)}>✕</button>
          </div>

          <div className="cwp-messages">
            {(nameSet || isLoggedIn) && messages.map((m, i) => (
              <div key={m.id || i} className={`cwp-msg ${m.sender_role === 'student' ? 'from-me' : 'from-them'}`}>
                <div className="cwp-bubble">
                  {m.is_pwd_request && <span style={{ fontSize: 10, opacity: .65, display: 'block', marginBottom: 2 }}>🔑 Password Request</span>}
                  {m.message}
                </div>
              </div>
            ))}
            <div ref={bottomRef} />
          </div>

          {isLoggedIn && (
            <div className="cwp-pwd-hint">
              🔑 Forgot password?
              <button className="cwp-pwd-btn" onClick={() => sendLoggedIn(true)}>Request via chat</button>
            </div>
          )}

          {!isLoggedIn && !nameSet ? (
            <div className="cwp-guest-prompt">
              <p>Your name (optional) — or just press Start</p>
              <div className="cwp-guest-row">
                <input
                  className="cwp-guest-input"
                  placeholder="e.g. Ahmed"
                  value={guestName}
                  onChange={e => setGuestName(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && setNameSet(true)}
                />
                <button className="cwp-guest-start" onClick={() => setNameSet(true)}>Start →</button>
              </div>
            </div>
          ) : (
            <div className="cwp-input-row">
              <textarea
                placeholder={isLoggedIn ? 'Type a message…' : 'Ask anything…'}
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); isLoggedIn ? sendLoggedIn() : sendGuest(); } }}
              />
              <button className="cwp-send" onClick={() => isLoggedIn ? sendLoggedIn() : sendGuest()} disabled={!input.trim()}>↑</button>
            </div>
          )}
        </div>
      )}
    </>
  );
}

/* ══ LANDING PAGE ════════════════════════════════════════════ */
export default function LandingPage() {
  const navigate = useNavigate();

  useEffect(() => {
    const token = localStorage.getItem('token');
    const role  = localStorage.getItem('role');
    if (token && role) navigate(`/${role}`);
  }, [navigate]);

  return (
    <div className="landing">

      {/* ── NAV ── */}
      <nav className="lnav">
        <div className="lnav-logo">
          <div className="lnav-logo-mark">CM</div>
          <span>Campus Mind</span>
        </div>
        <div className="lnav-links">
          <a href="#features">Features</a>
          <a href="#chat">Live Chat</a>
          <a href="#how">How it works</a>
        </div>
        <div className="lnav-actions">
          <button className="btn-lnav-ghost" onClick={() => navigate('/login')}>Sign In</button>
          <button className="btn-lnav-cta"   onClick={() => navigate('/register')}>Register</button>
        </div>
      </nav>

      {/* ── HERO ── */}
      <section className="hero">
        <div className="hero-eyebrow">
          <span className="hero-eyebrow-dot" />
          AI-Powered Campus Event Platform
        </div>

        <h1 className="hero-title">
          Find events you'll<br />
          actually <span className="hero-title-accent">love</span>
        </h1>

        <p className="hero-sub">
          Campus Mind learns from what you attend — no interest forms, no setup.
          Pure behavioral AI that gets smarter every time you check in.
        </p>

        <div className="hero-cta">
          <button className="hero-btn" onClick={() => navigate('/register')}>
            Get Started Free
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none"><path d="M3 8h10M9 4l4 4-4 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
          </button>
          <p className="hero-signin-link">
            Already have an account?{' '}
            <button onClick={() => navigate('/login')}>Sign in →</button>
          </p>
        </div>
      </section>

      {/* ── SOCIAL PROOF ── */}
      <div className="social-strip">
        {[['🤖','AI recommendations'],['📱','QR check-in'],['🏆','Points & levels'],['💬','Live chat support'],['📊','Analytics']].map(([icon, label], i, arr) => (
          <React.Fragment key={label}>
            <span className="social-item">{icon} {label}</span>
            {i < arr.length - 1 && <span className="social-dot" />}
          </React.Fragment>
        ))}
      </div>

      {/* ── FEATURES ── */}
      <section className="features" id="features">
        <div className="features-header">
          <div className="section-label">Built for modern campuses</div>
          <h2 className="section-h">Three roles. One platform.</h2>
          <p className="section-p">Everything students, organizers, and administrators need — in one place.</p>
        </div>
        <div className="features-grid">
          {[
            { icon: '🎓', color: '#eff6ff', border: '#bfdbfe', tag: 'Student', tagColor: '#1d4ed8', tagBg: '#eff6ff', title: 'Discover & Attend', desc: 'AI-curated events based on your attendance history. Register, get a QR pass, check in, earn points.', items: ['Activity-based AI recommendations','QR code event pass & check-in','Points, levels & badges','Schedule conflict detection'] },
            { icon: '📋', color: '#f0fdf4', border: '#bbf7d0', tag: 'Organizer', tagColor: '#166534', tagBg: '#f0fdf4', title: 'Create & Manage', desc: 'Create events, track registrations in real time, manage waitlists, and broadcast announcements.', items: ['Event creation & approval flow','Live participant dashboard','Attendance analytics & CSV export','Waitlist auto-promotion'] },
            { icon: '🔐', color: '#faf5ff', border: '#ddd6fe', tag: 'Admin', tagColor: '#6d28d9', tagBg: '#faf5ff', title: 'Control & Oversee', desc: 'Approve events, manage users, live chat with students, send passwords, and view all platform analytics.', items: ['Event approval workflow','User management & credentials','Live chat with all students','Platform-wide analytics'] },
          ].map(f => (
            <div className="fcard" key={f.tag}>
              <div className="fcard-icon-wrap" style={{ background: f.color, border: `1px solid ${f.border}` }}>{f.icon}</div>
              <span className="fcard-tag" style={{ background: f.tagBg, color: f.tagColor, border: `1px solid ${f.border}` }}>{f.tag}</span>
              <h3 style={{ marginTop: 12 }}>{f.title}</h3>
              <p>{f.desc}</p>
              <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
                {f.items.map(item => (
                  <li key={item} style={{ fontSize: 12.5, color: '#64748b', display: 'flex', alignItems: 'flex-start', gap: 7 }}>
                    <span style={{ color: '#0ea5e9', flexShrink: 0, marginTop: 1 }}>✓</span>{item}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* ── CHAT SECTION ── */}
      <section className="chat-section" id="chat">
        <div className="chat-section-inner">
          <div>
            <div className="section-label">Direct Admin Access</div>
            <h2 className="section-h">Live support,<br />no login needed</h2>
            <p className="section-p">Chat with the admin team directly — as a guest or signed-in student. Get help instantly.</p>
            <div className="chat-features-list">
              {[
                ['💬', 'No account required', 'Open the chat widget and start typing immediately'],
                ['🔑', 'Password recovery', 'Request your password via chat — admin sends or auto-emails it'],
                ['🤖', 'Smart auto-reply', 'Instant responses even when admin is away'],
                ['📧', 'Email notifications', 'Every important action triggers a beautiful email to you'],
              ].map(([icon, title, desc]) => (
                <div className="cf-row" key={title}>
                  <div className="cf-icon">{icon}</div>
                  <div><strong>{title}</strong><p>{desc}</p></div>
                </div>
              ))}
            </div>
          </div>

          {/* Static chat preview */}
          <div className="chat-preview">
            <div className="cpv-head">
              <div className="cpv-head-left">
                <div className="cpv-av">🎓</div>
                <div>
                  <div className="cpv-name">Campus Mind Support</div>
                  <div className="cpv-status"><span className="cpv-online" /> Admin online <span className="cpv-live">LIVE</span></div>
                </div>
              </div>
            </div>
            <div className="cpv-body">
              {[
                { me: false, text: "👋 Hi! How can I help you today?", t: "10:42 AM" },
                { me: true,  text: "I forgot my password", t: "10:43 AM" },
                { me: false, text: "🔑 No problem! I'll send it to your registered email right away.", t: "10:43 AM" },
                { me: true,  text: "Got it, thank you!", t: "10:44 AM" },
                { me: false, text: "✅ Done! Check your inbox. Anything else I can help with?", t: "10:44 AM" },
              ].map((m, i) => (
                <div key={i} className={`cpv-msg ${m.me ? 'me' : 'them'}`}>
                  <div className="cpv-bubble">{m.text}</div>
                  <div className="cpv-time">{m.t}</div>
                </div>
              ))}
            </div>
            <div className="cpv-input">
              <span>Type a message…</span>
              <div className="cpv-send-btn">↑</div>
            </div>
          </div>
        </div>
      </section>

      {/* ── HOW IT WORKS ── */}
      <section className="how-section" id="how">
        <div className="how-section-inner">
          <div className="how-header">
            <div className="section-label">Intelligent Recommendations</div>
            <h2 className="section-h">AI that learns what you love</h2>
            <p className="section-p">No preference forms. No checkboxes. Behavioral AI that improves every time you attend.</p>
          </div>
          <div className="how-steps">
            {[
              { n: '01', icon: '🎭', title: 'You attend events', desc: 'Each check-in signals your taste to the engine — with 4× weight vs just registering.' },
              { n: '02', icon: '🧠', title: 'ML analyzes patterns', desc: 'TF-IDF + KNN collaborative filtering finds your category weights and similar students.' },
              { n: '03', icon: '✨', title: 'Perfect matches appear', desc: 'Events surface ranked by match score. The more you attend, the sharper it gets.' },
            ].map(s => (
              <div className="how-step" key={s.n}>
                <div className="how-num">{s.n}</div>
                <div className="how-step-icon">{s.icon}</div>
                <h3>{s.title}</h3>
                <p>{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── EMAIL NOTIFICATIONS FEATURE HIGHLIGHT ── */}
      <section style={{ padding: '80px 48px', borderTop: '1px solid #f1f5f9' }}>
        <div style={{ maxWidth: 1040, margin: '0 auto', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 60, alignItems: 'center' }}>
          <div>
            <div className="section-label">Email Notifications</div>
            <h2 className="section-h">Always kept in the loop</h2>
            <p className="section-p">Campus Mind sends beautiful, informative emails for every important moment — so you never miss a thing.</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 24 }}>
              {[
                ['🎟️', 'Registration confirmed', 'Instant email with event details and QR token'],
                ['⏳', 'Waitlist & promotion',   'Added to waitlist, and notified the moment a spot opens'],
                ['✅', 'Check-in receipt',       'Points earned, total balance, and review reminder'],
                ['⏰', 'Event reminders',        '24-hour reminder so you never forget an event'],
                ['⭐', 'Review thank-you',       'Confirmation when your rating is received'],
              ].map(([icon, title, desc]) => (
                <div key={title} style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                  <div style={{ width: 34, height: 34, borderRadius: 9, background: '#f0f9ff', border: '1px solid #bae6fd', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, flexShrink: 0 }}>{icon}</div>
                  <div>
                    <strong style={{ fontSize: 13.5, fontWeight: 700, color: '#0f172a', display: 'block', marginBottom: 2 }}>{title}</strong>
                    <p style={{ fontSize: 12.5, color: '#64748b', margin: 0, lineHeight: 1.5 }}>{desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
          {/* Email preview mockup */}
          <div style={{ background: '#f8fafc', borderRadius: 16, border: '1px solid #e2e8f0', overflow: 'hidden', boxShadow: '0 8px 32px rgba(0,0,0,.07)' }}>
            <div style={{ background: '#0ea5e9', padding: '20px 24px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div style={{ width: 28, height: 28, background: 'rgba(255,255,255,.2)', borderRadius: 7, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 900, color: '#fff' }}>CM</div>
                <span style={{ color: '#fff', fontWeight: 800, fontSize: 14 }}>Campus Mind</span>
              </div>
            </div>
            <div style={{ padding: '20px 24px' }}>
              <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 10, padding: '12px 16px', marginBottom: 16, display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: 22 }}>✅</span>
                <div>
                  <p style={{ fontWeight: 800, color: '#166534', fontSize: 13, margin: 0 }}>Registration Confirmed!</p>
                  <p style={{ color: '#16a34a', fontSize: 11.5, margin: '2px 0 0' }}>You're all set for this event.</p>
                </div>
              </div>
              <p style={{ fontSize: 14, fontWeight: 800, color: '#0f172a', margin: '0 0 4px' }}>Tech Hackathon 2025</p>
              <p style={{ fontSize: 12.5, color: '#64748b', margin: '0 0 14px' }}>Hi <strong>Ahmed</strong>, your spot is confirmed!</p>
              <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 9, padding: '12px 14px', fontSize: 12, color: '#475569', lineHeight: 1.7 }}>
                <div>📅 <strong>Saturday, 1 March 2025 9:00 AM</strong></div>
                <div>📍 <strong>Engineering Hall A</strong></div>
                <div>🏆 <strong>+25 points on attendance</strong></div>
                <div>🎟️ <strong>CM-00001-003-A4F2</strong></div>
              </div>
              <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 8, padding: '10px 14px', marginTop: 12, fontSize: 11.5, color: '#1d4ed8' }}>
                💡 Your QR pass is in the My Events tab. Show it at the door!
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── CTA ── */}
      <section className="cta-section">
        <h2>Ready to get started?</h2>
        <p>Join Campus Mind and discover events tailored to exactly who you are.</p>
        <button className="hero-btn" onClick={() => navigate('/register')}>
          Create Your Account
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none"><path d="M3 8h10M9 4l4 4-4 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
        </button>
        <p className="cta-note">Admin login: admin@gmail.com / 12345678</p>
      </section>

      {/* ── FOOTER ── */}
      <footer className="lfooter">
        <div>
          <div className="lnav-logo" style={{ marginBottom: 6 }}>
            <div className="lnav-logo-mark">CM</div>
            <span>Campus Mind</span>
          </div>
          <p>AI-Powered Campus Event Management © 2025</p>
        </div>
        <div className="lfooter-links">
          <a href="#features">Features</a>
          <a href="#chat">Live Chat</a>
          <a href="#how">How it works</a>
          <a href="/login">Sign In</a>
        </div>
      </footer>

      <ChatWidget />
    </div>
  );
}
