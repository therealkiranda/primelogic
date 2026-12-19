import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { ArrowUpRight, Menu, ShoppingBag, X } from 'lucide-react';
import { Brand } from '../Brand';
import { ThemeToggle } from '../ThemeToggle';
const links=[['Products','/products'],['Services','/services'],['Solutions','/solutions'],['Hosting','/hosting'],['Projects','/projects'],['About','/about']];
export function Header(){const [open,setOpen]=useState(false);return <header className="site-header"><div className="header-inner"><Brand onClick={()=>setOpen(false)}/><nav className={`desktop-nav ${open?'mobile-open':''}`} aria-label="Main navigation">{links.map(([label,to])=><NavLink key={to} to={to} onClick={()=>setOpen(false)} className={({isActive})=>`nav-link ${isActive?'active':''}`}>{label}</NavLink>)}<NavLink to="/contact" className="nav-link mobile-contact" onClick={()=>setOpen(false)}>Contact</NavLink></nav><div className="header-actions"><ThemeToggle/><Link to="/cart" className="header-cart" aria-label="Shopping cart"><ShoppingBag size={18}/></Link><Link to="/login" className="header-login">Sign in</Link><Link to="/contact" className="button button-primary button-small header-quote">Let's talk <ArrowUpRight size={15}/></Link><button className="menu-toggle" aria-label={open?'Close menu':'Open menu'} onClick={()=>setOpen(!open)}>{open?<X/>:<Menu/>}</button></div></div></header>}
