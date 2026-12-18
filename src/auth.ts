// DEMO ONLY: these accounts are public on purpose and checked in the browser.
// The client build replaces this file with real authentication (Supabase Auth:
// invited users, hashed passwords, server-side role checks on uploads).

export type Role = 'admin' | 'viewer'
export interface User { email: string; name: string; role: Role }

export const DEMO_ACCOUNTS: (User & { password: string })[] = [
  { email: 'viewer@demo.com', password: 'demo123', name: 'Demo Viewer', role: 'viewer' },
  { email: 'admin@demo.com', password: 'demo123', name: 'Demo Admin', role: 'admin' },
]

const KEY = 'branch-dashboard-demo:user'

export function signIn(email: string, password: string): User | null {
  const acc = DEMO_ACCOUNTS.find((a) => a.email === email.trim().toLowerCase() && a.password === password)
  if (!acc) return null
  const user: User = { email: acc.email, name: acc.name, role: acc.role }
  sessionStorage.setItem(KEY, JSON.stringify(user))
  return user
}

export function currentUser(): User | null {
  try {
    const raw = sessionStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as User) : null
  } catch {
    return null
  }
}

export function signOut() {
  sessionStorage.removeItem(KEY)
}
