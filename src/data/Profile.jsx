import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useStore } from './Store';

// The counsellor's own row in public.counseller_profiles.
const TABLE = 'counseller_profiles';
const BUCKET = 'counseller-photos';
const ProfileCtx = createContext(null);
export const useProfile = () => useContext(ProfileCtx);

const explain = (error) => {
  if (['42703', 'PGRST204', '42P10', '42501'].includes(error.code) || /row-level security|bucket not found/i.test(error.message)) {
    return 'The database is not set up for profiles yet. Run supabase/setup.sql in the Supabase SQL Editor, then try again.';
  }
  return error.message || "Couldn't reach the server. Try again.";
};

// A new profile, not filled in yet and not skipped. The database trigger creates the row at
// sign-up, so "the row was missing" can't tell us whether this is the first visit.
const welcomeKey = (user) => `counsellor-erp:welcomed:${user.id}`;
const needsWelcome = (user, row) => !row.qualification && !row.bio && !localStorage.getItem(welcomeKey(user));

async function loadOrCreate(user) {
  // Slots repeat weekly: dates that have passed move to next week. The profile still loads if this fails.
  await supabase.rpc('roll_my_availability');
  const find = () => supabase.from(TABLE).select('*').eq('user_id', user.id).maybeSingle();
  const found = await find();
  if (found.error) throw found.error;
  if (found.data) return found.data;
  // handle_new_user() makes the row for email sign-ups. Google can't send signup_source, so a new
  // Google account is moved here from user_profiles (claim_counsellor_signup in supabase/setup.sql).
  const claimed = await supabase.rpc('claim_counsellor_signup');
  if (claimed.error && claimed.error.code !== 'PGRST202') throw claimed.error; // PGRST202: SQL not run yet
  // Fallback for any other account without a row. It never replaces an existing one.
  const meta = user.user_metadata || {};
  const made = await supabase.from(TABLE).upsert(
    { user_id: user.id, name: meta.full_name || meta.name || user.email.split('@')[0], image_url: meta.avatar_url || null },
    { onConflict: 'user_id', ignoreDuplicates: true }
  );
  if (made.error) throw made.error;
  const again = await find();
  if (again.error) throw again.error;
  if (!again.data) throw new Error("Your profile was created but can't be read back.");
  return again.data;
}

export function ProfileProvider({ user, children }) {
  const { update } = useStore();
  const [row, setRow] = useState(null);
  const [error, setError] = useState('');
  const [isNew, setIsNew] = useState(false);
  const [attempt, setAttempt] = useState(0);

  // The rest of the app shows the name, title and photo from here.
  const apply = useCallback((next) => {
    setRow(next);
    update((d) => {
      d.profile.name = next.name || d.profile.name;
      d.profile.title = next.qualification?.split(' · ')[0] || 'Counsellor';
      d.profile.photo = next.image_url || '';
    });
  }, [update]);

  useEffect(() => {
    let alive = true;
    setError('');
    loadOrCreate(user)
      .then((res) => { if (alive) { apply(res); setIsNew(needsWelcome(user, res)); } })
      .catch((e) => { if (alive) setError(explain(e)); });
    return () => { alive = false; };
  }, [user.id, attempt, apply]); // eslint-disable-line react-hooks/exhaustive-deps

  // Saves the fields, uploading `photo` (a JPEG blob) first. Returns an error message or null.
  const save = useCallback(async (fields, photo) => {
    let path = '';
    const photos = supabase.storage.from(BUCKET);
    try {
      const next = { ...fields };
      if (photo) {
        const name = `${user.id}/${Date.now()}.jpg`;
        const up = await photos.upload(name, photo, { contentType: 'image/jpeg' });
        if (up.error) throw up.error;
        path = name;
        next.image_url = photos.getPublicUrl(name).data.publicUrl;
      }
      const res = await supabase.from(TABLE).update(next).eq('user_id', user.id).select().single();
      if (res.error) throw res.error;
      const old = photo && row.image_url?.split(`/${BUCKET}/`)[1];
      if (old) photos.remove([old]).catch(() => {});
      apply(res.data);
      return null;
    } catch (e) {
      if (path) photos.remove([path]).catch(() => {});
      return explain(e);
    }
  }, [user.id, row, apply]);

  const value = useMemo(() => ({ row, error, isNew, save, retry: () => setAttempt((n) => n + 1), welcomed: () => { localStorage.setItem(welcomeKey(user), '1'); setIsNew(false); } }), [row, error, isNew, save, user.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return <ProfileCtx.Provider value={value}>{children}</ProfileCtx.Provider>;
}
