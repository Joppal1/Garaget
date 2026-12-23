// The backend that the app talks to: sign-in, the saved garage and pictures. The rest of the app
// only uses this interface, so a fake can stand in for Supabase in tests (see setBackend in
// src/core/account.js).
import { enabled } from './supabase.js';
import { currentUser, sendLoginLink, signOut, verifyCode } from './auth.js';
import { loadGarage, saveGarage } from './garage.js';
import { removeImage, uploadImage } from './images.js';
import { strava } from './strava.js';

/**
 * @typedef {object} Backend
 * @property {boolean} enabled  Whether accounts are available at all. When false, nothing else is called.
 * @property {() => Promise<{id: string, email: string} | null>} currentUser
 * @property {(email: string) => Promise<void>} sendLoginLink
 * @property {(email: string, code: string) => Promise<{id: string, email: string}>} verifyCode
 * @property {() => Promise<void>} signOut
 * @property {(userId: string) => Promise<{data: object, updated_at: string} | null>} loadGarage
 * @property {(userId: string, garage: object) => Promise<void>} saveGarage
 * @property {(userId: string, dataUrl: string) => Promise<string>} uploadImage  Resolves to the picture's URL.
 * @property {(userId: string, url: string) => Promise<void>} removeImage
 * @property {(action: 'connect' | 'sync' | 'disconnect', params?: object) => Promise<object>} strava
 *   Calls the server function. Throws an Error whose `code` is one of strava.error.* in src/i18n.
 */

/** @type {Backend} */
export const backend = {
  enabled,
  currentUser,
  sendLoginLink,
  verifyCode,
  signOut,
  loadGarage,
  saveGarage,
  uploadImage,
  removeImage,
  strava,
};
