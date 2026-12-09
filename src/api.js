import { supabase } from './supabase';

const BUCKET = 'tree-photos';
const SIGNED_URL_TTL = 60 * 60 * 6; // 6 hours

/* ---------- error handling ---------- */
export const errorMessage = (e) => {
  if (!e) return 'Something went wrong.';
  if (e.code === '23505') return 'Tree tag already exists. Please enter a unique tag.';
  if (e.code === '42501' || e.code === 'PGRST116' || e.code === 'NO_ROWS' || /row-level security/i.test(e.message || ''))
    return 'You do not have permission to do that.';
  return e.message || 'Something went wrong.';
};

/* ---------- row <-> app shape mapping ---------- */
const treeFromRow = (r, photo = '') => ({
  id: r.id,
  tag: r.tag,
  species: r.species,
  location: r.location || '',
  plantedOn: r.planted_on || '',
  status: r.status,
  lat: r.latitude,
  lng: r.longitude,
  notes: r.notes || '',
  photo,
  photoPath: r.photo_path || '',
  createdAt: (r.created_at || '').slice(0, 10),
});

const visitFromRow = (r) => ({
  id: r.id,
  treeId: r.tree_id,
  person: r.person_name,
  date: r.visit_date,
  action: r.action,
  note: r.note || '',
});

const scheduleFromRow = (r) => ({
  id: r.id,
  treeId: r.tree_id,
  assignedTo: r.assigned_to,
  dueDate: r.due_date,
  action: r.action,
  status: r.status,
  note: r.note || '',
});

/* ---------- photos (private bucket + signed URLs) ---------- */
async function signedUrls(paths) {
  const list = paths.filter(Boolean);
  if (!list.length) return {};
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(list, SIGNED_URL_TTL);
  if (error || !data) return {};
  return Object.fromEntries(data.filter((d) => d.signedUrl).map((d) => [d.path, d.signedUrl]));
}

async function uploadPhoto(file) {
  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
  const path = `${crypto.randomUUID()}.${ext || 'jpg'}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, {
    contentType: file.type || undefined,
    upsert: false,
  });
  if (error) throw error;
  return path;
}

/* ---------- auth ---------- */
export const signIn = async (email, password) => {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
};

export const signUp = async (email, password, fullName) => {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName } },
  });
  if (error) throw error;
  return data; // data.session is null when email confirmation is required
};

export const signOut = () => supabase.auth.signOut();

export async function getProfile(authUser) {
  const { data } = await supabase
    .from('profiles')
    .select('id, full_name, email, role')
    .eq('id', authUser.id)
    .maybeSingle();
  return {
    id: authUser.id,
    email: authUser.email,
    name: data?.full_name || authUser.email.split('@')[0],
    role: data?.role || 'Volunteer',
  };
}

/* ---------- reads ---------- */
export async function fetchAll() {
  const [t, v, s] = await Promise.all([
    supabase.from('trees').select('*').order('created_at', { ascending: false }),
    supabase.from('care_visits').select('*').order('visit_date', { ascending: false }),
    supabase.from('care_schedules').select('*').order('due_date', { ascending: true }),
  ]);
  for (const r of [t, v, s]) if (r.error) throw r.error;
  const urls = await signedUrls(t.data.map((r) => r.photo_path));
  return {
    trees: t.data.map((r) => treeFromRow(r, urls[r.photo_path] || '')),
    visits: v.data.map(visitFromRow),
    schedules: s.data.map(scheduleFromRow),
  };
}

/* ---------- trees ---------- */
export async function createTree(tree, user) {
  let photoPath = null;
  if (tree.photoFile) photoPath = await uploadPhoto(tree.photoFile);
  const { data, error } = await supabase
    .from('trees')
    .insert({
      tag: tree.tag,
      species: tree.species,
      location: tree.location,
      latitude: tree.lat,
      longitude: tree.lng,
      planted_on: tree.plantedOn || null,
      status: tree.status,
      notes: tree.notes || null,
      photo_path: photoPath,
      created_by: user.id,
    })
    .select()
    .single();
  if (error) {
    if (photoPath) await supabase.storage.from(BUCKET).remove([photoPath]); // don't leave orphan uploads
    throw error;
  }
  const urls = await signedUrls([photoPath]);
  return treeFromRow(data, urls[photoPath] || '');
}

export async function updateTree(tree) {
  let photoPath = tree.photoPath || null;
  let newPath = null;
  if (tree.photoFile) {
    newPath = await uploadPhoto(tree.photoFile);
    photoPath = newPath;
  }
  const { data, error } = await supabase
    .from('trees')
    .update({
      status: tree.status,
      location: tree.location,
      notes: tree.notes || null,
      latitude: tree.lat,
      longitude: tree.lng,
      photo_path: photoPath,
    })
    .eq('id', tree.id)
    .select()
    .single(); // errors (PGRST116) if RLS blocked the update
  if (error) {
    if (newPath) await supabase.storage.from(BUCKET).remove([newPath]); // don't leave an orphan upload
    throw error;
  }
  if (newPath && tree.photoPath) await supabase.storage.from(BUCKET).remove([tree.photoPath]); // remove the old photo
  const urls = await signedUrls([photoPath]);
  return treeFromRow(data, urls[photoPath] || tree.photo);
}

export async function deleteTree(tree) {
  const { data, error } = await supabase.from('trees').delete().eq('id', tree.id).select('id');
  if (error) throw error;
  if (!data?.length) throw Object.assign(new Error('Not allowed'), { code: 'NO_ROWS' });
  if (tree.photoPath) await supabase.storage.from(BUCKET).remove([tree.photoPath]);
  return true;
}

/* ---------- care visits ---------- */
export async function createVisit(v, user) {
  const { data, error } = await supabase
    .from('care_visits')
    .insert({
      tree_id: v.treeId,
      volunteer_id: user.id,
      person_name: user.name,
      visit_date: v.date,
      action: v.action,
      note: v.note || null,
    })
    .select()
    .single();
  if (error) throw error;
  return visitFromRow(data);
}

/* ---------- care schedules ---------- */
export async function createSchedule(s) {
  const { data, error } = await supabase
    .from('care_schedules')
    .insert({
      tree_id: s.treeId,
      assigned_to: s.assignedTo,
      due_date: s.dueDate,
      action: s.action,
      status: 'Pending',
      note: s.note || null,
    })
    .select()
    .single();
  if (error) throw error;
  return scheduleFromRow(data);
}

export async function completeSchedule(id) {
  const { data, error } = await supabase
    .from('care_schedules')
    .update({ status: 'Completed' })
    .eq('id', id)
    .select('id');
  if (error) throw error;
  if (!data?.length) throw Object.assign(new Error('Not allowed'), { code: 'NO_ROWS' });
  return true;
}

export async function deleteSchedule(id) {
  const { data, error } = await supabase.from('care_schedules').delete().eq('id', id).select('id');
  if (error) throw error;
  if (!data?.length) throw Object.assign(new Error('Not allowed'), { code: 'NO_ROWS' });
  return true;
}
