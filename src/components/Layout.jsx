import { Link, NavLink, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import IdleGuard from '../auth/IdleGuard';
import { StoreProvider, useStore } from '../data/Store';
import { ProfileProvider, useProfile } from '../data/Profile';
import { initials } from '../data/seed';
import { todoCount, unreadCount } from '../data/selectors';
import { Avatar, Icon, Logo, UIProvider } from './ui';

export function RequireAuth() {
  const { user, loading } = useAuth();
  const { pathname, search } = useLocation();
  if (loading) return <div className="loading">Loading…</div>;
  if (!user) return <Navigate to="/login" replace state={pathname === '/' ? null : { from: pathname + search }} />;
  return <StoreProvider key={user.id} user={user}><ProfileProvider user={user}><UIProvider><IdleGuard /><Outlet /></UIProvider></ProfileProvider></StoreProvider>;
}

export function Layout() {
  const { state } = useStore();
  const { isNew } = useProfile();
  const { pathname } = useLocation();
  const { profile, settings } = state;
  const items = [['Today', '/'], ['Calendar', '/calendar'], ['Clients', '/clients'], ['To-do', '/todo', todoCount(state)], ['Messages', '/messages', unreadCount(state)], ['Earnings', '/earnings']];
  if (isNew && pathname !== '/welcome') return <Navigate to="/welcome" replace />;
  return (
    <div className="shell">
      <nav aria-label="Main" className="side">
        <div className="side-brand"><Logo /><span><b>{profile.practice}</b><small>Counsellor workspace</small></span></div>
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
