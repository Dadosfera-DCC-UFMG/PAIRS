// Public entry point at "/". The app itself starts at "/app" (SetupPage).

import { useState } from 'react'
import { TopBar } from '../../components/TopBar'
import { Hero } from './Hero'
import { Context } from './Context'
import { PipelineScrollytelling } from './PipelineScrollytelling'
import { OutputAnatomy } from './OutputAnatomy'
import { FinalCta } from './FinalCta'
import { readStoredRunId } from '../../state/runStorage'

export function LandingPage() {
  // Someone who already has a session shouldn't be greeted as a new visitor.
  // Read once on mount: localStorage can't change while this page is open.
  const [hasSession] = useState(() => readStoredRunId() !== null)
  const ctaLabel = hasSession ? 'Retomar sessão' : 'Começar'

  return (
    <div className="flex min-h-full flex-col">
      <TopBar />
      <main className="flex-1">
        <Hero ctaLabel={ctaLabel} />
        <Context />
        <PipelineScrollytelling />
        <OutputAnatomy />
        <FinalCta ctaLabel={ctaLabel} />
      </main>
    </div>
  )
}
