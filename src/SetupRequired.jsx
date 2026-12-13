// Shown instead of the app when the Supabase keys are missing from .env.
import Logo from './components/Logo.jsx'

export default function SetupRequired() {
  return (
    <main className="grid min-h-screen place-items-center bg-bg px-4 py-10 text-ink">
      <div className="w-full max-w-xl rounded-2xl border border-line bg-surface p-7 sm:p-9">
        <Logo size={36} />
        <h1 className="mt-6 text-2xl font-semibold">Supabase is not connected</h1>
        <p className="mt-2 text-sm text-muted">ClassOrbit stores everything in Supabase. Add your project keys, then restart the dev server.</p>
        <ol className="mt-5 list-decimal space-y-2 pl-5 text-sm">
          <li>Copy <code className="rounded bg-raised px-1.5 py-0.5">.env.example</code> to <code className="rounded bg-raised px-1.5 py-0.5">.env</code></li>
          <li>Fill in <code className="rounded bg-raised px-1.5 py-0.5">VITE_SUPABASE_URL</code> and <code className="rounded bg-raised px-1.5 py-0.5">VITE_SUPABASE_PUBLISHABLE_KEY</code></li>
          <li>Run the SQL files in <code className="rounded bg-raised px-1.5 py-0.5">supabase/</code> once (see the README)</li>
          <li>Run <code className="rounded bg-raised px-1.5 py-0.5">npm run dev</code> again</li>
        </ol>
        <p className="mt-5 text-xs text-muted">On Vercel: Project Settings, Environment Variables, then redeploy.</p>
      </div>
    </main>
  )
}
