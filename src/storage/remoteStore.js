// Signed-in storage: the show list lives in Supabase (table user_shows).
// Row Level Security makes sure a user can only touch their own rows.

const TABLE = 'user_shows'

function toRow(userId, show) {
  return { user_id: userId, show_id: show.id, name: show.name, image: show.image ?? null }
}

export function createRemoteStore(supabase, userId) {
  return {
    kind: 'remote',
    async load() {
      const { data, error } = await supabase
        .from(TABLE)
        .select('show_id, name, image, added_at')
        .order('added_at')
      if (error) throw error
      return data.map((r) => ({
        id: r.show_id,
        name: r.name,
        image: r.image,
        addedAt: Date.parse(r.added_at),
      }))
    },
    async add(show) {
      const { error } = await supabase
        .from(TABLE)
        .upsert(toRow(userId, show), { onConflict: 'user_id,show_id', ignoreDuplicates: true })
      if (error) throw error
    },
    async remove(id) {
      const { error } = await supabase.from(TABLE).delete().eq('show_id', id)
      if (error) throw error
    },
    /** Merge a list of shows into the account. Shows already there are left alone. */
    async addMany(shows) {
      if (shows.length === 0) return
      const { error } = await supabase
        .from(TABLE)
        .upsert(
          shows.map((s) => toRow(userId, s)),
          { onConflict: 'user_id,show_id', ignoreDuplicates: true },
        )
      if (error) throw error
    },
  }
}
