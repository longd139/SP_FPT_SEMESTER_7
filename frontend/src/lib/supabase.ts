import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'http://127.0.0.1:54321';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export async function uploadPrivateStudyFile(userId: string, folder: string, file: File) {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const path = `${userId}/${folder}/${Date.now()}_${safeName}`;
  const { error } = await supabase.storage.from('study-docs').upload(path, file, {
    upsert: true,
  });
  if (error) throw error;
  return path;
}

export async function getSignedStudyFileUrl(storagePath: string) {
  const { data, error } = await supabase.storage.from('study-docs').createSignedUrl(storagePath, 3600);
  if (error) throw error;
  return data.signedUrl;
}
