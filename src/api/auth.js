// Sign-in with an email link or code. No password is needed: whoever has access to the email gets in.
import { enabled, supabase } from './supabase.js';

/** The signed-in user, or null. Also picks up the sign-in when arriving from the link in the email. */
export async function currentUser() {
  if (!enabled) return null;
  const { data } = await (await supabase()).auth.getSession();
  return data.session?.user ?? null;
}

/** Sends a sign-in link and code to an email address. */
export async function sendLoginLink(email) {
  const { error } = await (await supabase()).auth.signInWithOtp({
    email,
    options: { emailRedirectTo: location.origin + location.pathname },
  });
  if (error) throw error;
}

/** Signs in with the code from the email. Also works if the mail client has already "opened" the link. */
export async function verifyCode(email, code) {
  const { data, error } = await (await supabase()).auth.verifyOtp({ email, token: code, type: 'email' });
  if (error) throw error;
  return data.user;
}

export async function signOut() {
  await (await supabase()).auth.signOut();
}
