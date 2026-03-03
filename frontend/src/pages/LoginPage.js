import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { authAPI } from '../services/api';

export default function LoginPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPwd, setShowPwd] = useState(false);

  const handleSubmit = async e => {
    e.preventDefault(); setError(''); setLoading(true);
    try {
      const res = await authAPI.login(form);
      const data = res.data;
      localStorage.setItem('token', data.token);
      localStorage.setItem('role', data.role);
      localStorage.setItem('user', JSON.stringify(data));
      navigate(`/${data.role}`);
    } catch (err) {
      setError(err.response?.data?.detail || 'Invalid credentials');
    } finally { setLoading(false); }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-header">
          <Link to="/" className="auth-logo">🎓 Campus Mind</Link>
          <h1>Welcome Back</h1>
          <p>Sign in to your account</p>
        </div>

        <div style={{ background:'var(--p-50)', border:'1px solid var(--p-100)', borderRadius:'var(--r)', padding:'12px 16px', marginBottom:20, fontSize:12.5, color:'var(--p-700)' }}>
          🔐 <strong>Admin:</strong> admin@gmail.com / 12345678
        </div>

        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label">Email Address</label>
            <input className="form-control" type="email" placeholder="you@university.edu"
              value={form.email} onChange={e=>setForm({...form,email:e.target.value})} required autoFocus/>
          </div>
          <div className="form-group">
            <label className="form-label">Password</label>
            <div style={{ position:'relative' }}>
              <input className="form-control" type={showPwd?'text':'password'} placeholder="Your password"
                value={form.password} onChange={e=>setForm({...form,password:e.target.value})} required style={{ paddingRight:44 }}/>
              <button type="button" onClick={()=>setShowPwd(!showPwd)} style={{ position:'absolute',right:10,top:'50%',transform:'translateY(-50%)',background:'none',border:'none',cursor:'pointer',fontSize:15,color:'var(--n-400)' }}>
                {showPwd?'🙈':'👁'}
              </button>
            </div>
          </div>

          <button className="btn btn-primary btn-lg" style={{ width:'100%', justifyContent:'center', borderRadius:'var(--r)', marginBottom:14 }}
            type="submit" disabled={loading}>
            {loading ? '⏳ Signing in...' : 'Sign In →'}
          </button>
        </form>

        <div style={{ background:'var(--w-50)', border:'1px solid var(--w-200)', borderRadius:'var(--r)', padding:'10px 14px', fontSize:12, color:'var(--w-600)', marginBottom:16 }}>
          🔑 <strong>Forgot password?</strong> After logging in, go to the <strong>Support Chat</strong> tab and click <strong>"Forgot Password"</strong> — we'll send it to your registered email.
        </div>

        <div className="auth-footer">
          Don't have an account? <Link to="/register">Register here</Link>
        </div>
      </div>
    </div>
  );
}
