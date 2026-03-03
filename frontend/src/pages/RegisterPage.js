import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { authAPI } from '../services/api';

const DEPARTMENTS = ["Computer Science","Electrical Engineering","Mechanical Engineering","Civil Engineering","Business Administration","Economics","Mathematics","Physics","Chemistry","Biology","English","History","Psychology","Architecture","Law","Medicine"];

export default function RegisterPage() {
  const navigate = useNavigate();
  const [type, setType] = useState('student');
  const [form, setForm] = useState({ name:'', student_id:'', email:'', department:DEPARTMENTS[0], password:'' });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPwd, setShowPwd] = useState(false);

  const handleSubmit = async e => {
    e.preventDefault(); setError(''); setLoading(true);
    try {
      let res;
      if (type === 'student') {
        res = await authAPI.registerStudent({ name:form.name, student_id:parseInt(form.student_id), email:form.email, department:form.department, password:form.password, interests:[] });
      } else {
        res = await authAPI.registerOrganizer({ name:form.name, email:form.email, department:form.department, password:form.password });
      }
      const data = res.data;
      localStorage.setItem('token', data.token);
      localStorage.setItem('role', data.role);
      localStorage.setItem('user', JSON.stringify(data));
      setSuccess('Account created! Redirecting...');
      setTimeout(() => navigate(`/${data.role}`), 1000);
    } catch (err) { setError(err.response?.data?.detail || 'Registration failed'); }
    finally { setLoading(false); }
  };

  return (
    <div className="auth-page">
      <div className="auth-card auth-card-wide">
        <div className="auth-header">
          <Link to="/" className="auth-logo">🎓 Campus Mind</Link>
          <h1>Create Account</h1>
          <p>Join your campus event community</p>
        </div>

        <div className="type-switcher">
          <button className={`type-btn ${type==='student'?'active':''}`} onClick={()=>setType('student')}>🎓 Student</button>
          <button className={`type-btn ${type==='organizer'?'active':''}`} onClick={()=>setType('organizer')}>📋 Organizer</button>
        </div>

        {error && <div className="alert alert-error">{error}</div>}
        {success && <div className="alert alert-success">{success}</div>}

        <form onSubmit={handleSubmit}>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Full Name *</label>
              <input className="form-control" placeholder="Your full name" value={form.name} onChange={e=>setForm({...form,name:e.target.value})} required minLength={2}/>
            </div>
            {type==='student' && (
              <div className="form-group">
                <label className="form-label">Student ID *</label>
                <input className="form-control" type="number" placeholder="e.g. 12345" value={form.student_id} onChange={e=>setForm({...form,student_id:e.target.value})} required/>
              </div>
            )}
          </div>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Email Address *</label>
              <input className="form-control" type="email" placeholder="you@university.edu" value={form.email} onChange={e=>setForm({...form,email:e.target.value})} required/>
            </div>
            <div className="form-group">
              <label className="form-label">Department *</label>
              <select className="form-control" value={form.department} onChange={e=>setForm({...form,department:e.target.value})}>
                {DEPARTMENTS.map(d=><option key={d}>{d}</option>)}
              </select>
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Password * (min 6 chars)</label>
            <div style={{position:'relative'}}>
              <input className="form-control" type={showPwd?'text':'password'} placeholder="Create a strong password" value={form.password} onChange={e=>setForm({...form,password:e.target.value})} minLength={6} required style={{paddingRight:44}}/>
              <button type="button" onClick={()=>setShowPwd(!showPwd)} style={{position:'absolute',right:10,top:'50%',transform:'translateY(-50%)',background:'none',border:'none',cursor:'pointer',fontSize:15,color:'var(--n-400)'}}>
                {showPwd?'🙈':'👁'}
              </button>
            </div>
          </div>

          {type==='student' && (
            <div style={{background:'linear-gradient(135deg,var(--p-50),#f0fdf4)',border:'1px solid var(--p-200)',borderRadius:'var(--r)',padding:'14px 16px',marginBottom:18,display:'flex',gap:12,alignItems:'flex-start'}}>
              <span style={{fontSize:22,flexShrink:0}}>🤖</span>
              <div>
                <div style={{fontWeight:700,fontSize:13,color:'var(--p-700)',marginBottom:3}}>AI-Powered Recommendations</div>
                <div style={{fontSize:12,color:'var(--p-600)',lineHeight:1.5}}>No interests to choose — our AI learns your preferences automatically from the events you attend. The more you explore, the smarter it gets.</div>
              </div>
            </div>
          )}

          <button className="btn btn-primary btn-lg" style={{width:'100%',justifyContent:'center',borderRadius:'var(--r)',marginTop:4}} type="submit" disabled={loading}>
            {loading?'⏳ Creating...': `Create ${type==='student'?'Student':'Organizer'} Account →`}
          </button>
        </form>

        <div className="auth-footer">Already have an account? <Link to="/login">Sign in</Link></div>
      </div>
    </div>
  );
}
