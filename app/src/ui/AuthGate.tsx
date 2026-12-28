import { createContext, type FormEvent, type ReactNode, useContext, useEffect, useState } from 'react'
import { MALL_KN } from '../data/kannada'
import { api, SIGNED_OUT } from '../server/client'

const SignOutContext = createContext<(() => void) | null>(null)

/** Shows the sign-in page when the backend asks for one. The backend enforces it; this is only the door. */
export function AuthGate({ children, waiting }: { children: ReactNode; waiting: ReactNode }) {
  const [state, setState] = useState<{ checked: boolean; required: boolean; signedIn: boolean }>({ checked: false, required: false, signedIn: false })
  useEffect(() => {
    // If the backend cannot be reached, show the app: it says so itself and nothing is served without a session.
    void api.session().then((s) => setState({ checked: true, ...s }), () => setState({ checked: true, required: false, signedIn: true }))
    const out = () => setState({ checked: true, required: true, signedIn: false })
    window.addEventListener(SIGNED_OUT, out)
    return () => window.removeEventListener(SIGNED_OUT, out)
  }, [])
  if (!state.checked) return <>{waiting}</>
  if (!state.signedIn) return <Login />
  const signOut = state.required ? () => void api.logout().then(() => location.reload()) : null
  return <SignOutContext.Provider value={signOut}>{children}</SignOutContext.Provider>
}

export function SignOut({ className = '' }: { className?: string }) {
  const signOut = useContext(SignOutContext)
  if (!signOut) return null
  return <button onClick={signOut} className={`text-fine whitespace-nowrap text-ink-2 underline underline-offset-2 hover:text-ink ${className}`}>Sign out</button>
}

function Login() {
  const [error, setError] = useState(''), [busy, setBusy] = useState(false)
  useEffect(() => { document.title = 'Sign in | Nexus Shantiniketan' }, [])
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    setBusy(true)
    setError('')
    try {
      await api.login({ username: String(form.get('username')), password: String(form.get('password')) })
      if (!(await api.session()).signedIn) throw new Error('This browser did not keep the sign-in. Allow cookies and try again.')
      location.reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed')
      setBusy(false)
    }
  }
  const field = 'mt-1 block w-full rounded-sm border border-rule bg-well px-3 py-2 text-lead'
  return (
    <main className="flex h-full items-center justify-center overflow-auto bg-paper p-4">
      <form onSubmit={(e) => void submit(e)} className="w-full max-w-sm rounded-md border border-rule border-t-4 border-t-brand bg-sheet p-6 shadow-panel">
        <p className="brand-line text-title font-bold">Nexus Shantiniketan</p>
        <p lang="kn" className="text-ink-2">{MALL_KN}</p>
        <h1 className="mt-5 text-lead font-semibold">Sign in to the command centre</h1>
        <label className="mt-4 block font-medium">Username<input name="username" autoComplete="username" autoCapitalize="none" required autoFocus className={field} /></label>
        <label className="mt-3 block font-medium">Password<input name="password" type="password" autoComplete="current-password" required className={field} /></label>
        <p role="alert" className="mt-2 min-h-5 text-fine text-critical">{error}</p>
        <button disabled={busy} className="mt-2 w-full rounded-sm bg-brand px-4 py-2.5 font-medium text-on-brand hover:bg-brand-deep disabled:opacity-60">{busy ? 'Signing in' : 'Sign in'}</button>
        <p className="mt-4 text-fine text-ink-2">Demonstration. All data is simulated.</p>
      </form>
    </main>
  )
}
