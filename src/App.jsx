import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthCallback, ForgotPassword, Login, PublicOnly, ResetPassword, Signup } from './auth/AuthPages';
import { Layout, RequireAuth } from './components/Layout';
import Today from './pages/Today';
import Calendar from './pages/Calendar';
import Clients from './pages/Clients';
import Todo from './pages/Todo';
import Messages from './pages/Messages';
import Earnings from './pages/Earnings';
import Settings from './pages/Settings';
import Welcome from './pages/Welcome';
import Join from './pages/Join';
import SessionRoom from './pages/SessionRoom';
import NoteEditor from './pages/NoteEditor';
import Record from './pages/record/Record';
import Overview from './pages/record/Overview';
import Background from './pages/record/Background';
import Schedule from './pages/record/Schedule';
import Notes from './pages/record/Notes';
import Assessments from './pages/record/Assessments';
import Plan from './pages/record/Plan';
import Family from './pages/record/Family';
import Risk from './pages/record/Risk';

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<PublicOnly><Login /></PublicOnly>} />
      <Route path="/signup" element={<PublicOnly><Signup /></PublicOnly>} />
      <Route path="/forgot-password" element={<PublicOnly><ForgotPassword /></PublicOnly>} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/auth/callback" element={<AuthCallback />} />
      <Route path="/join/:sessionId" element={<Join />} />
      <Route element={<RequireAuth />}>
        <Route path="/session/:sessionId" element={<SessionRoom />} />
        <Route element={<Layout />}>
          <Route index element={<Today />} />
          <Route path="/calendar" element={<Calendar />} />
          <Route path="/clients" element={<Clients />} />
          <Route path="/clients/:clientId/notes/:noteId/edit" element={<NoteEditor />} />
          <Route path="/clients/:clientId" element={<Record />}>
            <Route index element={<Overview />} />
            <Route path="background" element={<Background />} />
            <Route path="schedule" element={<Schedule />} />
            <Route path="notes" element={<Notes />} />
            <Route path="assessments" element={<Assessments />} />
            <Route path="plan" element={<Plan />} />
            <Route path="family" element={<Family />} />
            <Route path="risk" element={<Risk />} />
          </Route>
          <Route path="/todo" element={<Todo />} />
          <Route path="/messages" element={<Messages />} />
          <Route path="/earnings" element={<Earnings />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/welcome" element={<Welcome />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
