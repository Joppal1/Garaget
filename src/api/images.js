// Pictures are stored in the user's own folder, and the folder name is the user id.
import { BUCKET, supabase } from './supabase.js';

/** Uploads a picture (a data: URL) to the user's own folder and returns its public URL. */
export async function uploadImage(userId, dataUrl) {
  const blob = await (await fetch(dataUrl)).blob();
  const ext = blob.type === 'image/webp' ? 'webp' : blob.type === 'image/png' ? 'png' : 'jpg';
  const path = `${userId}/${crypto.randomUUID()}.${ext}`;
  const storage = (await supabase()).storage.from(BUCKET);
  const { error } = await storage.upload(path, blob, { contentType: blob.type, cacheControl: '31536000' });
  if (error) throw error;
  return storage.getPublicUrl(path).data.publicUrl;
}

/**
 * Removes an uploaded picture when it is replaced. Pictures that ship with the site (img/…), pictures
 * from somewhere else, and anything outside the user's own folder are left alone.
 */
export async function removeImage(userId, url) {
  const marker = `/storage/v1/object/public/${BUCKET}/`;
  if (!url?.includes(marker)) return;
  let path;
  try {
    path = decodeURIComponent(url.split(marker)[1]);
  } catch {
    return; // a broken URL is not one of ours
  }
  if (!path.startsWith(`${userId}/`)) return;
  if (path.split('/').some(part => part === '.' || part === '..')) return; // no stepping out of the folder
  await (await supabase()).storage.from(BUCKET).remove([path]);
}
