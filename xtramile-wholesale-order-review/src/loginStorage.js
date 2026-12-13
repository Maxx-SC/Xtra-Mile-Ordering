// Supabase owns session serialization. Passwords are handled by the browser.
let rememberNext = false
export function rememberLogin(enabled) {
  rememberNext = enabled
}

function read(area, key) {
  try { return window[area].getItem(key) } catch { return null }
}

const memory = new Map()
export const loginStorage = {
  getItem(key) {
    return memory.get(key) ?? read('sessionStorage', key) ?? read('localStorage', key)
  },
  setItem(key, value) {
    // A different tab may remember a different account during a token refresh.
    const temporary = memory.has(key) || read('sessionStorage', key) !== null
    const persistent = !temporary && (rememberNext || read('localStorage', key) !== null)
    memory.delete(key)
    if (persistent) {
      try {
        window.localStorage.setItem(key, value)
        return
      } catch { /* Restricted browser storage. Keep this session temporary. */ }
    }
    try { window.sessionStorage.setItem(key, value) }
    catch { memory.set(key, value) }
  },
  removeItem(key) {
    const temporary = memory.has(key) || read('sessionStorage', key) !== null
    memory.delete(key)
    for (const area of temporary ? ['sessionStorage'] : ['localStorage']) {
      try { window[area].removeItem(key) } catch { /* Storage disabled */ }
    }
  }
}
