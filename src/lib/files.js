import { supabase } from './supabase';

// Private documents. They open only through links that work for one minute.
const bucket = () => supabase.storage.from('client-documents');
export const MAX_FILE = 10 * 1024 * 1024;

export async function uploadDocument(userId, folder, file) {
  const path = `${userId}/${folder}/${crypto.randomUUID()}-${file.name.replace(/[^\w.-]+/g, '_').slice(-80)}`;
  const { error } = await bucket().upload(path, file, { contentType: file.type || 'application/octet-stream' });
  if (error) throw error;
  return path;
}
export async function openDocument(path, name) {
  const { data, error } = await bucket().createSignedUrl(path, 60, { download: name });
  if (error) throw error;
  Object.assign(document.createElement('a'), { href: data.signedUrl }).click();
}
export const removeDocument = (path) => bucket().remove([path]);
