'use server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { signOut } from '@/auth';
import { audit } from '@/lib/audit';
import { anonymizeUser, deletionBlocker } from '@/lib/gdpr';
import { getSession } from '@/lib/session';

export async function deleteAccount(formData: FormData) {
  const s = await getSession();
  if (!s) redirect('/');
  const words = ['VERWIJDER', 'SUPPRIMER', 'DELETE', 'LÖSCHEN'];
  if (!words.includes(String(formData.get('confirm') || '').trim().toUpperCase())) redirect('/app/profile?delete=confirm');
  const blocker = await deletionBlocker(s.user.id);
  if (blocker) redirect(`/app/profile?delete=${blocker}`);
  await anonymizeUser(s.user.id);
  await audit('ACCOUNT_DELETED', { actorId: s.user.id });
  try { await signOut({ redirect: false }); } catch { /* demo session has no Auth.js cookie */ }
  const jar = await cookies();
  jar.delete('uid');
  jar.delete('view');
  redirect('/?deleted=1');
}
