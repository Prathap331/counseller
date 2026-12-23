import { useEffect } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import IdleGuard from '../auth/IdleGuard';
import { StoreProvider, useStore } from '../data/Store';
import { ChatProvider, useChat } from '../data/Chat';
import { ProfileProvider, useProfile } from '../data/Profile';
import { initials } from '../data/people';
import { todoCount } from '../data/selectors';
import { TODAY, todayNow } from '../lib/dates';
import { useAlerts } from './useAlerts';
import { Avatar, Icon, Logo, UIProvider } from './ui';

const Alerts = ({ user }) => { useAlerts(user); return null; };

export function RequireAuth() {
  const { user, loading } = useAuth();
  const { pathname, search } = useLocation();
  // The app works with one date for "today", so start afresh when the day changes, but not in the middle of a session.
  useEffect(() => {
    const check = () => { if (todayNow() !== TODAY && !pathname.startsWith('/session/')) window.location.reload(); };
    check();
    const t = setInterval(check, 60_000);
    return () => clearInterval(t);
  }, [pathname]);
  if (loading) return <div className="loading">Loading…</div>;
  if (!user) return <Navigate to="/login" replace state={pathname === '/' ? null : { from: pathname + search }} />;
  return <StoreProvider key={user.id} user={user}><ProfileProvider user={user}><ChatProvider user={user}><UIProvider><IdleGuard /><Alerts user={user} /><Outlet /></UIProvider></ChatProvider></ProfileProvider></StoreProvider>;
}

export function Layout() {
  const { state } = useStore();
  const { isNew } = useProfile();
  const { unread } = useChat();
  const { pathname } = useLocation();
  const { profile, settings } = state;
  const items = [['Today', '/'], ['Calendar', '/calendar'], ['Clients', '/clients'], ['To-do', '/todo', todoCount(state)], ['Messages', '/messages', unread], ['Earnings', '/earnings']];
  if (isNew && pathname !== '/welcome') return <Navigate to="/welcome" replace />;
  return (
    <div className="shell">
      <nav aria-label="Main" className="side">
        <div className="side-brand"><Logo /><span><b>{profile.practice || 'My practice'}</b><small>Counsellor workspace</small></span></div>
        <div className="side-links">
          {items.map(([label, to, badge]) => <NavLink key={to} to={to} end={to === '/'}><span>{label}</span>{badge > 0 && <span className="badge">{badge}</span>}</NavLink>)}
        </div>
        <div className="side-sync"><span className={settings.gcal ? 'dot on' : 'dot'} />{settings.gcal ? 'Google Calendar on' : 'Google Calendar off'}</div>
        <div className="side-me">
          <Avatar name={initials(profile.name)} photo={profile.photo} size={36} />
          <span><b>{profile.name}</b><small>{profile.title}</small></span>
          <Link to="/settings" aria-label="Settings"><Icon name="gear" /></Link>
        </div>
      </nav>
      <main className="main"><Outlet /></main>
    </div>
  );
}
