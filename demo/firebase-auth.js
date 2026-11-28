// DEMO MODE ONLY. Fake login: any email + any password works, nothing leaves the browser.
const listeners = new Set()
let currentUser = null

function emit() {
  for (const fn of listeners) fn(currentUser)
}

export function getAuth() {
  return { demo: true }
}

export function onAuthStateChanged(_auth, callback) {
  listeners.add(callback)
  setTimeout(() => callback(currentUser), 0)
  return () => listeners.delete(callback)
}

export async function signInWithEmailAndPassword(_auth, email) {
  await new Promise((r) => setTimeout(r, 300))
  currentUser = { uid: 'demo', email }
  emit()
  return { user: currentUser }
}

export class GoogleAuthProvider {}

export async function signInWithPopup() {
  await new Promise((r) => setTimeout(r, 300))
  currentUser = { uid: 'demo-google', email: 'demo.google@vesta.test' }
  emit()
  return { user: currentUser }
}

export async function signOut() {
  currentUser = null
  emit()
}
