import { freshDatabase, normalizeDatabase, STORAGE_KEY, LEGACY_KEY, isRecord, isDate } from './model.js';

const key = 'current';
const DATA = 'training';
const PHOTOS = 'photos';
export const photoTypes = ['Front','Side','Back'];
const fail = message => { throw new Error(message); };
const unique = items => {
  const keys = new Set();
  for (const x of items) {
    if (!isRecord(x)) fail('Invalid entry.');
    if (x.id == null) continue;
    if (keys.has(String(x.id))) fail('Duplicate entries found. No data has been changed.');
    keys.add(String(x.id));
  }
};
export function decode(raw, today) {
  if (!isRecord(raw) || !Array.isArray(raw.workouts) || !Array.isArray(raw.weight)) fail('Choose an Athlete HQ backup.');
  for (const name of ['workouts','weight','programme','recovery','rugby','meals','foods','exceptions']) {
    if (raw[name] != null && !Array.isArray(raw[name])) fail('Invalid list in backup.');
    unique(raw[name] || []);
  }
  for (const item of [...raw.workouts, ...(raw.active ? [raw.active] : [])]) {
    if (!isRecord(item) || !isDate(item.date) || !Array.isArray(item.exercises)) fail('Invalid session.');
    unique(item.exercises);
    for (const e of item.exercises) {
      if (!Array.isArray(e.sets) || !e.name?.trim()) fail('Invalid exercise.');
      unique(e.sets);
      for (const set of e.sets) {
        for (const [k, max] of [['weight',100000],['reps',86400],['rir',10]]) {
          if (set[k] != null && !(Number(set[k]) >= 0 && Number(set[k]) <= max)) fail('Invalid set.');
        }
      }
    }
  }
  if (raw.active && raw.workouts.some(w => w.id === raw.active.id && w.id != null)) fail('Active workout also in history.');
  for (const p of raw.programme || []) {
    if (!Array.isArray(p.exercises) || !p.name?.trim() || p.exercises.some(e => !e?.name?.trim())) fail('Invalid programme.');
    unique(p.exercises);
  }
  const db = normalizeDatabase(raw,today);
  for (const name of ['workouts','weight','programme','recovery','rugby','meals','foods','exceptions']) {
    if (raw[name] && raw[name].length !== db[name].length) fail('Some entries could not be read. Check your backup.');
  }
  return db;
}

export function parseBackup(text, current, today) {
  const value = JSON.parse(text);
  const photosOnly = value?.format === 'athlete-photos';
  const data = photosOnly ? null : decode(value, today);
  const pictures = value.photos;
  if (photosOnly && !Array.isArray(pictures)) fail('This photo archive is incomplete.');
  if (pictures != null) {
    if (!Array.isArray(pictures)) fail('Invalid photo archive.');
    unique(pictures);
    for (const p of pictures) {
      if (typeof p.id !== 'string' || !p.id || !photoTypes.includes(p.type) || !isDate(p.date) ||
        typeof p.url !== 'string' || !/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/=]+$/.test(p.url) ||
        p.url.length > 12000000) fail('Invalid photo. Use an original Athlete HQ photo backup.');
    }
  }
  const overlap = data?.workouts.filter(w => current.workouts.some(x => x.id === w.id)).length || 0;
  return { data, pictures, photosOnly, overlap };
}

const read = request => new Promise((resolve,reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});
export async function connect(today, name = 'AthleteHQ-local', legacyStore = () => localStorage) {
  const request = indexedDB.open(name, 1);
  request.onupgradeneeded = () => {
    request.result.createObjectStore(DATA);
    request.result.createObjectStore(PHOTOS, {keyPath:'id'});
  };
  const idb = await read(request);
  idb.onversionchange = () => idb.close();
  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(name + '-revision') : null;
  let revision = 0;
  let busy = 0, queue = Promise.resolve(), broken = false;
  const snapshot = () => read(idb.transaction(DATA).objectStore(DATA).get(key));
  const fetchPhotos = () => read(idb.transaction(PHOTOS).objectStore(PHOTOS).getAll());
  const write = (value, {pictures, reset = false} = {}) => new Promise((resolve,reject) => {
    const tx = idb.transaction(pictures ? [DATA, PHOTOS] : [DATA], 'readwrite');
    const store = tx.objectStore(DATA);
    const get = store.get(key);
    let conflict = false;
    get.onsuccess = () => {
      if ((get.result?.revision ?? 0) !== revision) {
        conflict = true;
        tx.abort();
        return;
      }
      store.put({revision:revision + 1, data:value},key);
      if (pictures) {
        const photos = tx.objectStore(PHOTOS);
        if (!pictures.merge) photos.clear();
        for (const p of pictures.rows) photos.put(p);
        if (pictures.remove) photos.delete(pictures.remove);
      }
    };
    tx.onabort = () => reject(new Error(conflict ? 'Changed in another tab. Reload before editing.' :
      'Could not save. Check free space and export a backup.'));
    tx.oncomplete = () => {
      revision++;
      if (reset) {
        try {
          for (const k of [STORAGE_KEY,LEGACY_KEY,'ahq-backup']) legacyStore().removeItem(k);
        } catch { /* The new empty database is authoritative. */ }
      }
      channel?.postMessage(revision);
      resolve();
    };
  });

  // Old keys stay untouched until an explicit reset. A failed migration can be retried.
  const stored = await snapshot();
  let db, error = '';
  try {
    if (stored) {
      revision = stored.revision;
      db = decode(stored.data,today);
    } else {
      const old = legacyStore().getItem(STORAGE_KEY) ?? legacyStore().getItem(LEGACY_KEY);
      db = old === null ? freshDatabase(today) : decode(JSON.parse(old),today);
      await write(db);
    }
  } catch {
    db = freshDatabase(today);
    error = 'Could not migrate your data. The original is intact. Restore a backup before editing.';
  }
  return {
    db, error, fetchPhotos, channel, close() { idb.close(); channel?.close(); }, get busy() { return busy > 0; },
    get broken() { return broken; },
    async refresh() {
      const next = await snapshot();
      if (next && next.revision > revision && !busy && !broken) {
        const data = decode(next.data,today);
        revision = next.revision;
        return data;
      }
    },
    save(value, options = {}) {
      busy++;
      queue = queue.then(async () => {
        if (broken && !options.restore) throw Error('Reload before editing.');
        await write(value,options);
        broken = false;
      }).catch(e => {
        broken = true;
        options.failed?.(e);
      }).finally(() => { busy--; });
      return queue;
    },
    flush: () => queue,
  };
}

// Read a local image, resize it and discard EXIF/location information.
export async function localPhoto(file) {
  if (!file?.size || !file.type.startsWith('image/')) fail('Choose a photo first.');
  if (!/^image\/(jpeg|png|heic|heif|webp|avif)$/i.test(file.type)) fail('Choose a JPEG, HEIC, WebP or PNG image.');
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1,1440/Math.max(img.naturalWidth,img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
    return canvas.toDataURL('image/jpeg',.84);
  } finally { URL.revokeObjectURL(url); }
}
