// One sticky bottom bar for every step: back on the left and the primary
// action on the right. Job progress lives in the global pipeline rail.
// Fixed (not just sticky) so it always stays reachable regardless of how
// long the page above it is.

import type { ReactNode } from 'react'

interface StepFooterProps {
  left?: ReactNode
  right?: ReactNode
}

export function StepFooter({ left, right }: StepFooterProps) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 max-h-[45dvh] overflow-y-auto border-t border-[var(--border)] bg-[var(--panel)]/95 backdrop-blur">
      <div className="mx-auto grid max-w-[1440px] grid-cols-2 items-center gap-2 px-4 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:gap-3 sm:py-3 md:px-8">
        <div className="col-start-1 flex min-w-0 items-center gap-2 [&>button]:min-w-0 [&>button]:flex-1 sm:[&>button]:flex-none">
          {left}
        </div>
        <div className="col-start-2 flex min-w-0 items-center justify-end gap-2 [&>button]:min-w-0 [&>button]:flex-1 sm:[&>button]:flex-none">
          {right}
        </div>
      </div>
    </div>
  )
}
