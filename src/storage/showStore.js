// Picks where the show list lives, based on whether someone is signed in.
// Every store has the same async interface: load(), add(show), remove(id).
// That's all the app depends on.

import { supabase } from '../lib/supabase.js'
import { localStore } from './localStore.js'
import { createRemoteStore } from './remoteStore.js'

export function getStore(user) {
  return user && supabase ? createRemoteStore(supabase, user.id) : localStore
}

/**
 * On sign-in, move anything saved locally (from before signing in) into the
 * account, then clear the local copy. Returns how many shows were moved.
 * Safe to run more than once: duplicates are ignored.
 */
export async function syncLocalToAccount(remote) {
  const local = await localStore.load()
  if (local.length === 0) return 0
  await remote.addMany(local)
  await localStore.clear() // only cleared once the upload succeeded
  return local.length
}
