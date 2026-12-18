import { useState, type FormEvent } from 'react'
import { DEMO_ACCOUNTS, signIn, type User } from '../auth'

export function Login({ onSignIn }: { onSignIn: (u: User) => void }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')

  function submit(e: FormEvent) {
    e.preventDefault()
    const u = signIn(email, password)
    if (u) onSignIn(u)
    else setError('Email or password is incorrect. Use one of the demo accounts below.')
  }

  function useAccount(i: number) {
    setEmail(DEMO_ACCOUNTS[i].email)
    setPassword(DEMO_ACCOUNTS[i].password)
    setError('')
  }

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="brand">
          <span className="brand-mark" aria-hidden>▦</span>
          <div>
            <div className="brand-name">Branch Performance</div>
            <div className="brand-sub">Monthly review dashboard</div>
          </div>
        </div>
        <form onSubmit={submit} className="login-form">
          <label>
            Email
            <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </label>
          <label>
            Password
            <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </label>
          {error && <div className="form-error" role="alert">{error}</div>}
          <button type="submit" className="btn btn-primary btn-block">Sign in</button>
        </form>
        <div className="demo-accounts">
          <div className="demo-title">Demo accounts (password <code>demo123</code>)</div>
          {DEMO_ACCOUNTS.map((a, i) => (
            <button key={a.email} type="button" className="demo-account" onClick={() => useAccount(i)}>
              <span>{a.email}</span>
              <span className="muted">{a.role === 'admin' ? 'Can upload new data' : 'View only'}</span>
            </button>
          ))}
        </div>
      </div>
      <p className="login-note">Demo with fictional data. No real company information is used.</p>
    </div>
  )
}
