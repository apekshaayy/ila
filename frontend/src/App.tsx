import { useCallback, useEffect, useState } from 'react'
import { ApiError, getHealth, moderateContent } from './lib/api'
import type { HealthStatus, ModerationResult } from './types/moderation'
import { ModeratePage } from './pages/ModeratePage'

type PageId = 'moderate' | 'forms'

const pages: PageId[] = ['moderate', 'forms']

function pageFromHash(): PageId {
  const candidate = window.location.hash.replace(/^#\/?/, '') as PageId
  return pages.includes(candidate) ? candidate : 'moderate'
}

export default function App() {
  const [page, setPage] = useState<PageId>(pageFromHash)
  const [health, setHealth] = useState<HealthStatus | null>(null)
  const [busy, setBusy] = useState(false)
  const [pipelineStep, setPipelineStep] = useState(0)
  const [result, setResult] = useState<ModerationResult | null>(null)
  const [error, setError] = useState<{ code: string; message: string } | null>(null)

  const refreshHealth = useCallback(async () => {
    try {
      const next = await getHealth()
      setHealth(next)
    } catch {
      setHealth(null)
    }
  }, [])

  useEffect(() => {
    const onHashChange = () => {
      setPage(pageFromHash())
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }

    window.addEventListener('hashchange', onHashChange)

    return () => {
      window.removeEventListener('hashchange', onHashChange)
    }
  }, [])

  useEffect(() => {
    const initial = window.setTimeout(() => void refreshHealth(), 0)

    const interval = window.setInterval(() => {
      void refreshHealth()
    }, 30000)

    return () => {
      window.clearTimeout(initial)
      window.clearInterval(interval)
    }
  }, [refreshHealth])

  const navigate = (next: PageId) => {
    window.location.hash = next
    setPage(next)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handleModeration = async (content: string) => {
    setBusy(true)
    setError(null)
    setResult(null)
    setPipelineStep(0)

    const progress = window.setInterval(() => {
      setPipelineStep((current) => Math.min(current + 1, 2))
    }, 650)

    try {
      const moderationResult = await moderateContent(content)

      setResult(moderationResult)
      setPipelineStep(3)
    } catch (caught) {
      const apiError =
        caught instanceof ApiError
          ? caught
          : new ApiError(
              'An unexpected client error occurred.',
              'server_error',
            )

      setError({
        code: apiError.code,
        message: apiError.message,
      })

      if (apiError.result) {
        setResult(apiError.result)
        setPipelineStep(3)
      }
    } finally {
      window.clearInterval(progress)
      setBusy(false)
      void refreshHealth()
    }
  }

  return (
    <div className="min-h-screen bg-paper text-ink">
      <header className="sticky top-0 z-50 border-b-3 border-ink bg-paper">
        <div className="mx-auto flex max-w-[1500px] items-stretch">
          <button
            className="flex items-center border-r-3 border-ink bg-signal-yellow px-5 py-3"
            onClick={() => navigate('moderate')}
            aria-label="Go to ILA"
          >
            <span className="font-display text-3xl font-black leading-none">
              ILA.
            </span>
          </button>

          <nav
            className="flex flex-1"
            aria-label="Primary navigation"
          >
            <button
              onClick={() => navigate('moderate')}
              aria-current={page === 'moderate' ? 'page' : undefined}
              className={`min-h-14 flex-1 border-r-2 border-ink px-4 font-mono text-xs font-black uppercase tracking-wider ${
                page === 'moderate'
                  ? 'bg-ink text-white'
                  : 'bg-paper hover:bg-white'
              }`}
            >
              Text Moderation
            </button>

            <button
              onClick={() => navigate('forms')}
              aria-current={page === 'forms' ? 'page' : undefined}
              className={`min-h-14 flex-1 px-4 font-mono text-xs font-black uppercase tracking-wider ${
                page === 'forms'
                  ? 'bg-ink text-white'
                  : 'bg-paper hover:bg-white'
              }`}
            >
              Google Forms
            </button>
          </nav>
        </div>
      </header>

      <main id="main-content">
        {page === 'moderate' && (
          <ModeratePage
            maxChars={health?.maxChars ?? 8000}
            busy={busy}
            pipelineStep={pipelineStep}
            result={result}
            error={error}
            onSubmit={handleModeration}
          />
        )}

        {page === 'forms' && (
          <section className="mx-auto max-w-[1400px] px-5 py-10 sm:px-8 sm:py-14">
            <header className="mb-10 border-b-4 border-ink pb-8">
              <span className="border-2 border-ink bg-signal-blue px-3 py-1 font-mono text-xs font-black uppercase tracking-wider text-white">
                Input / 02
              </span>

              <h1 className="mt-5 font-display text-5xl font-black uppercase sm:text-7xl">
                Google
                <br />
                Forms.
              </h1>

              <p className="mt-5 max-w-2xl text-lg font-semibold">
                Connect a Google Form and send submitted responses through the
                same ILA moderation engine.
              </p>
            </header>

            <div className="border-4 border-ink bg-white p-6 shadow-brutal-lg">
              <p className="font-mono text-xs font-black uppercase tracking-wider">
                Google Form integration
              </p>

              <h2 className="mt-2 font-display text-3xl font-black uppercase">
                Coming next
              </h2>

              <p className="mt-3 max-w-xl font-semibold text-ink/70">
                This workflow will use the same moderation engine as text
                moderation. Form responses will be ingested, analyzed, and
                returned with a moderation decision, category, confidence,
                and escalation status.
              </p>
            </div>
          </section>
        )}
      </main>

      <footer className="border-t-4 border-ink bg-ink text-white">
        <div className="mx-auto max-w-[1500px] px-5 py-6 sm:px-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="font-display text-3xl font-black">ILA.</p>
              <p className="mt-1 font-mono text-xs font-bold uppercase text-white/60">
                AI content moderation
              </p>
            </div>

            <p className="max-w-md text-right font-mono text-xs font-bold uppercase text-white/60">
              Automated decisions require human oversight in high-risk
              production use.
            </p>
          </div>
        </div>
      </footer>
    </div>
  )
}