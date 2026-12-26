import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.0/+esm';
import { SUPABASE_URL, SUPABASE_ANON_KEY, EMAIL_DOMAIN } from './config.js';

export const configured = !/YOUR-/.test(SUPABASE_URL) && !/YOUR-/.test(SUPABASE_ANON_KEY);
export const sb = configured ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;

export const nice = e => {
  const m = (e && e.message) || String(e);
  if (/Invalid login/i.test(m)) return 'Wrong username or password';
  if (/already registered/i.test(m)) return 'That username is taken';
  if (/email address.*invalid/i.test(m)) return 'Sign-up rejected: change EMAIL_DOMAIN in js/config.js';
  if (/Failed to fetch|NetworkError/i.test(m)) return 'Can’t reach Supabase';
  return m;
};

/* auth: username + password, mapped to a private email behind the scenes */
const email = u => `${u}@${EMAIL_DOMAIN}`;
export const cleanName = u => u.trim().toLowerCase();
export const username = u => (u && u.user_metadata && u.user_metadata.username) || '';
export async function getUser() { const { data } = await sb.auth.getSession(); return data.session ? data.session.user : null; }
export async function signIn(u, p) { const { error } = await sb.auth.signInWithPassword({ email: email(u), password: p }); if (error) throw error; }
export async function signUp(u, p) {
  const { data, error } = await sb.auth.signUp({ email: email(u), password: p, options: { data: { username: u } } });
  if (error) throw error;
  if (!data.session) throw new Error('Turn off “Confirm email” in Supabase: Authentication > Providers > Email.');
}
export const signOut = () => sb.auth.signOut();

/* stories */
const ck = ({ data, error }) => { if (error) throw error; return data; };
export const listStories = uid => sb.from('stories').select('id,name,is_public,updated_at').eq('owner', uid).order('updated_at', { ascending: false }).then(ck);
export const loadStory = id => sb.from('stories').select('id,name,data,is_public,owner').eq('id', id).maybeSingle().then(ck);
export const createStory = (name, data) => sb.from('stories').insert({ name, data }).select('id,name').single().then(ck);
export const saveStory = (id, name, data) => sb.from('stories').update({ name, data }).eq('id', id).then(ck);
export const renameStory = (id, name) => sb.from('stories').update({ name }).eq('id', id).then(ck);
export const deleteStory = id => sb.from('stories').delete().eq('id', id).then(ck);
export const setPublic = (id, v) => sb.from('stories').update({ is_public: v }).eq('id', id).then(ck);

export const ownerName = id => sb.rpc('story_owner', { sid: id }).then(ck);

/* comments */
export const listComments = id => sb.from('comments').select('*').eq('story_id', id).order('created_at', { ascending: true }).then(ck);
export const addComment = (story_id, author_name, body, a = {}) => sb.from('comments').insert({ story_id, author_name, body, card: a.card || null, ax: a.ax ?? null, ay: a.ay ?? null, ...(a.parent ? { parent: a.parent } : {}) }).then(ck);
export const deleteComment = id => sb.from('comments').delete().eq('id', id).then(ck);

/* sayings for the Pro popup: anyone can read them, only site admins can change them (enforced by supabase/migration_sayings.sql) */
export const isAdmin = uid => sb.from('site_admins').select('user_id').eq('user_id', uid).then(({ data }) => !!(data && data.length));
export const listSayings = () => sb.from('sayings').select('id,text').order('id').then(ck);
export const addSayings = list => sb.from('sayings').insert(list.map(text => ({ text }))).then(ck);
export const deleteSaying = id => sb.from('sayings').delete().eq('id', id).select('id').then(ck).then(r => { if (!r.length) throw new Error('Not deleted'); });
export const getProSettings = () => sb.from('pro_settings').select('data').eq('id', 1).then(ck).then(r => (r[0] ? r[0].data : null));
export const saveProSettings = data => sb.from('pro_settings').upsert({ id: 1, data }).then(ck);
