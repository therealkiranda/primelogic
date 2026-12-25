import { FormEvent, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, LockKeyhole } from 'lucide-react';
import { Helmet } from 'react-helmet-async';
import { api } from '../lib/api';

type AuthResponse = { user: { id:number; name:string; email:string; role:string }; token:string };
type AuthMode='login'|'register'|'forgot'|'reset';
export function AuthPage({mode}:{mode:AuthMode}) {
 const [notice,setNotice]=useState('');const [busy,setBusy]=useState(false);const navigate=useNavigate();const [params]=useSearchParams();
 const title=mode==='login'?'Welcome back':mode==='register'?'Create your account':mode==='reset'?'Choose a new password':'Reset your password';
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();setNotice('');const fd=new FormData(e.currentTarget);const email=String(fd.get('email')||'');
  setBusy(true);
  try{
   if(mode==='forgot'){
    await api.post('/auth/forgot-password',{email});
    setNotice('If an account exists for this email, password reset instructions have been sent.');
    return;
   }
   if(mode==='reset'){
    await api.post('/auth/reset-password',{email,token:String(fd.get('token')||''),password:String(fd.get('password')||''),password_confirmation:String(fd.get('password_confirmation')||'')});
    navigate('/login',{replace:true});return;
   }
   const password=String(fd.get('password')||'');const payload:Record<string,string>={email,password};
   if(mode==='register'){payload.name=String(fd.get('name')||'');payload.company=String(fd.get('company')||'');payload.password_confirmation=String(fd.get('password_confirmation')||'');}
   const result=await api.post<AuthResponse>(mode==='login'?'/auth/login':'/auth/register',payload);
   localStorage.setItem('pl_access_token',result.token);localStorage.setItem('pl_user',JSON.stringify(result.user));
   navigate(['admin','super_admin'].includes(result.user.role)?'/admin':'/portal',{replace:true});
  }catch(err){setNotice(err instanceof Error?err.message:'Unable to complete the request. Please try again.');}
  finally{setBusy(false)}
 }
 return <><Helmet><title>{title} | Prime Logic</title></Helmet><section className="auth-wrap"><div className="auth-decoration"><div className="auth-orbit a"/><div className="auth-orbit b"/><div className="auth-logo">PL<span>.</span></div><span className="eyebrow"><i/> PRIME LOGIC ACCOUNT</span><h2>Your work.<br/><span className="gradient-text">One place.</span></h2><p>Access your products, downloads, licenses, invoices and support requests through your customer workspace.</p></div><div className="auth-card"><Link to="/" className="back-link"><ArrowLeft size={15}/> Back to website</Link><div className="auth-icon"><LockKeyhole size={22}/></div><h1>{title}</h1><p>{mode==='login'?'Sign in to continue to your customer portal.':mode==='register'?'Create an account to manage your Prime Logic products.':mode==='reset'?'Enter your email, reset token and a new password.':'Enter your email to request password reset instructions.'}</p><form onSubmit={submit}>
 {mode==='register'&&<label>Full name<input required name="name" autoComplete="name" placeholder="Your full name"/></label>}
 <label>Email address<input type="email" name="email" required autoComplete="email" placeholder="you@example.com"/></label>
 {mode==='reset'&&<input type="hidden" name="token" value={params.get('token')||''}/>}
 {mode!=='forgot'&&<label>Password<input type="password" name="password" required minLength={mode==='register'||mode==='reset'?10:1} autoComplete={mode==='login'?'current-password':'new-password'} placeholder={mode==='login'?'Your password':'At least 10 characters'}/></label>}
 {(mode==='register'||mode==='reset')&&<label>Confirm password<input type="password" name="password_confirmation" required minLength={10} autoComplete="new-password" placeholder="Repeat your password"/></label>}
 {mode==='register'&&<label>Company name <span>(optional)</span><input name="company" placeholder="Your company"/></label>}
 <button className="button button-primary auth-submit" type="submit" disabled={busy}>{busy?'Please wait…':mode==='login'?'Sign in':mode==='register'?'Create account':mode==='reset'?'Reset password':'Send reset instructions'} <ArrowRight size={17}/></button>
 </form>{notice&&<div className="inline-notice" role="alert">{notice}</div>}{mode==='login'&&<Link className="auth-sub-link" to="/forgot-password">Forgot password?</Link>}{mode==='login'?<div className="auth-switch">New to Prime Logic? <Link to="/register">Create an account</Link></div>:mode==='register'?<div className="auth-switch">Already have an account? <Link to="/login">Sign in</Link></div>:<div className="auth-switch"><Link to="/login">Return to sign in</Link></div>}<small className="auth-security">Protected account access · API authentication enabled</small></div></section></>;
}
