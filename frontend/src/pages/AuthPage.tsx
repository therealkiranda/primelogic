import { FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, LockKeyhole } from 'lucide-react';
import { Helmet } from 'react-helmet-async';
import { api } from '../lib/api';

type AuthResponse = { user: { id:number; name:string; email:string; role:string }; token:string };
export function AuthPage({mode}:{mode:'login'|'register'|'forgot'}) {
  const [notice,setNotice]=useState(''); const [busy,setBusy]=useState(false); const navigate=useNavigate();
  const title=mode==='login'?'Welcome back':mode==='register'?'Create your account':'Reset your password';
  async function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault(); setNotice('');
    if(mode==='forgot'){setNotice('Password reset email delivery is not configured yet. Please contact info@primelogic.com.np.');return;}
    const fd=new FormData(e.currentTarget); const email=String(fd.get('email')||''); const password=String(fd.get('password')||'');
    const payload:Record<string,string>={email,password};
    if(mode==='register'){payload.name=String(fd.get('name')||'');payload.company=String(fd.get('company')||'');payload.password_confirmation=String(fd.get('password_confirmation')||'');}
    setBusy(true);
    try {
      const result=await api.post<AuthResponse>(mode==='login'?'/auth/login':'/auth/register',payload);
      localStorage.setItem('pl_access_token',result.token);
      localStorage.setItem('pl_user',JSON.stringify(result.user));
      navigate(['admin','super_admin'].includes(result.user.role)?'/admin':'/portal',{replace:true});
    } catch(err) { setNotice(err instanceof Error?err.message:'Unable to authenticate. Please try again.'); }
    finally { setBusy(false); }
  }
  return <><Helmet><title>{title} | Prime Logic</title></Helmet><section className="auth-wrap"><div className="auth-decoration"><div className="auth-orbit a"/><div className="auth-orbit b"/><div className="auth-logo">PL<span>.</span></div><span className="eyebrow"><i/> PRIME LOGIC ACCOUNT</span><h2>Your work.<br/><span className="gradient-text">One place.</span></h2><p>Access your products, downloads, licenses, invoices and support requests through your customer workspace.</p></div><div className="auth-card"><Link to="/" className="back-link"><ArrowLeft size={15}/> Back to website</Link><div className="auth-icon"><LockKeyhole size={22}/></div><h1>{title}</h1><p>{mode==='login'?'Sign in to continue to your customer portal.':mode==='register'?'Create an account to manage your Prime Logic products.':'Enter your email to request password reset instructions.'}</p><form onSubmit={submit}>
    {mode==='register'&&<label>Full name<input required name="name" autoComplete="name" placeholder="Your full name"/></label>}
    <label>Email address<input type="email" name="email" required autoComplete="email" placeholder="you@example.com"/></label>
    {mode!=='forgot'&&<label>Password<input type="password" name="password" required minLength={mode==='register'?10:1} autoComplete={mode==='login'?'current-password':'new-password'} placeholder={mode==='register'?'At least 10 characters':'Your password'}/></label>}
    {mode==='register'&&<><label>Confirm password<input type="password" name="password_confirmation" required minLength={10} autoComplete="new-password" placeholder="Repeat your password"/></label><label>Company name <span>(optional)</span><input name="company" placeholder="Your company"/></label></>}
    <button className="button button-primary auth-submit" type="submit" disabled={busy}>{busy?'Please wait…':mode==='login'?'Sign in':mode==='register'?'Create account':'Request reset'} <ArrowRight size={17}/></button>
  </form>{notice&&<div className="inline-notice" role="alert">{notice}</div>}{mode==='login'&&<Link className="auth-sub-link" to="/forgot-password">Forgot password?</Link>}{mode==='login'?<div className="auth-switch">New to Prime Logic? <Link to="/register">Create an account</Link></div>:mode==='register'?<div className="auth-switch">Already have an account? <Link to="/login">Sign in</Link></div>:<div className="auth-switch"><Link to="/login">Return to sign in</Link></div>}<small className="auth-security">Protected account access · API authentication enabled</small></div></section></>;
}
