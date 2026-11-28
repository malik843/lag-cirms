import { useEffect, useState } from 'react'

type ApiStatus = 'checking' | 'ok' | 'unreachable'

function App() {
  const [apiStatus, setApiStatus] = useState<ApiStatus>('checking')

  useEffect(() => {
    const controller = new AbortController()

    async function checkHealth() {
      try {
        const res = await fetch('/api/health', { signal: controller.signal })
        if (!res.ok) {
          setApiStatus('unreachable')
          return
        }
        const data: unknown = await res.json()
        if (
          typeof data === 'object' &&
          data !== null &&
          'status' in data &&
          data.status === 'ok'
        ) {
          setApiStatus('ok')
        } else {
          setApiStatus('unreachable')
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return
        setApiStatus('unreachable')
      }
    }

    void checkHealth()
    return () => controller.abort()
  }, [])

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <div
        role="region"
        aria-label="Synthetic data notice"
        className="bg-amber-400 px-4 py-2.5 text-center text-sm font-semibold tracking-wide text-slate-950 border-b border-amber-500"
      >
        SYNTHETIC DATA: demo only, no real police records
      </div>

      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-3xl px-6 py-5">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            LAG-CIRMS Demo
          </h1>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-6 py-10">
        <section
          aria-live="polite"
          className="rounded-lg border border-slate-200 bg-white p-6 shadow-xs"
        >
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            System Status
          </h2>
          <div className="mt-3 flex items-center gap-3">
            <span
              aria-hidden="true"
              className={`inline-block h-3 w-3 rounded-full ${
                apiStatus === 'ok'
                  ? 'bg-emerald-500'
                  : apiStatus === 'unreachable'
                    ? 'bg-red-500'
                    : 'bg-slate-400 animate-pulse'
              }`}
            />
            <p className="text-lg font-medium text-slate-900">
              {apiStatus === 'ok'
                ? 'API: ok'
                : apiStatus === 'unreachable'
                  ? 'API: unreachable'
                  : 'API: checking...'}
            </p>
          </div>
        </section>
      </main>
    </div>
  )
}

export default App
