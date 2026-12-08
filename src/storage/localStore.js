// Logged-out storage: the show list lives in this browser only.

const KEY = 'nexton.shows.v1'

function read() {
  try {
    const raw = localStorage.getItem(KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function write(shows) {
  localStorage.setItem(KEY, JSON.stringify(shows))
}

export const localStore = {
  kind: 'local',
  async load() {
    return read()
  },
  async add(show) {
    const shows = read()
    if (!shows.some((s) => s.id === show.id)) {
      write([...shows, { id: show.id, name: show.name, image: show.image, addedAt: Date.now() }])
    }
  },
  async remove(id) {
    write(read().filter((s) => s.id !== id))
  },
  async clear() {
    localStorage.removeItem(KEY)
  },
}
