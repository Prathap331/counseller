import { useNavigate } from 'react-router-dom';
import ProfileForm from '../components/ProfileForm';
import { Card } from '../components/ui';
import { useProfile } from '../data/Profile';

// Shown to a new counsellor until they fill in their profile or skip.
export default function Welcome() {
  const { welcomed } = useProfile();
  const navigate = useNavigate();
  const done = () => { welcomed(); navigate('/', { replace: true }); };
  return (
    <div className="narrow">
      <div><h1>Set up your profile</h1><span className="muted">This is what families see when they choose a counsellor. You can change it later in Settings.</span></div>
      <Card><ProfileForm onSaved={done} submit="Save and continue"><button type="button" className="btn" onClick={done}>Skip for now</button></ProfileForm></Card>
    </div>
  );
}
