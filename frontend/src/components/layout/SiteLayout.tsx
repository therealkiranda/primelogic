import { Outlet } from 'react-router-dom';
import { Header } from './Header';
import { Footer } from './Footer';
export function SiteLayout(){return <div className="app-shell"><Header/><main><Outlet/></main><Footer/></div>}
