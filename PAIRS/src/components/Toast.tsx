// Minimal global toast: showToast(...) from anywhere, <ToastViewport/> mounted
// once at the app root. No context/provider needed — a module-level store is
// enough for a single-viewport notification stack. Each toast can be
// dismissed early by dragging it sideways (mouse) or a trackpad two-finger
// swipe (wheel deltaX) — not just waiting out the 4s timer.

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type PointerEvent,
  type WheelEvent,
} from 'react'
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'

export type ToastVariant = 'info' | 'success' | 'error'

interface Toast {
  id: number
  message: string
  variant: ToastVariant
}

let toasts: Toast[] = []
let nextId = 0
const listeners = new Set<() => void>()
const dismissTimers = new Map<number, ReturnType<typeof setTimeout>>()

function emit() {
  for (const listener of listeners) listener()
}

function dismissToast(id: number) {
  const timer = dismissTimers.get(id)
  if (timer) clearTimeout(timer)
  dismissTimers.delete(id)
  toasts = toasts.filter((t) => t.id !== id)
  emit()
}

export function showToast(message: string, variant: ToastVariant = 'info') {
  const id = nextId++
  toasts = [...toasts, { id, message, variant }]
  emit()
  // Errors need more reading time than routine confirmations. Every toast can
  // also be dismissed immediately with the keyboard-accessible close button.
  const timeout = variant === 'error' ? 9000 : 6000
  dismissTimers.set(id, setTimeout(() => dismissToast(id), timeout))
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function getSnapshot() {
  return toasts
}

const VARIANT_STYLES: Record<ToastVariant, string> = {
  info: 'border-[var(--border)] bg-[var(--panel)] text-[var(--text)]',
  success: 'border-emerald-500/30 bg-[var(--panel)] text-[var(--text)]',
  error: 'border-red-500/30 bg-[var(--panel)] text-[var(--text)]',
}

const VARIANT_ICON = {
  info: Info,
  success: CheckCircle2,
  error: AlertCircle,
} as const

const VARIANT_ICON_COLOR: Record<ToastVariant, string> = {
  info: 'text-[var(--text-muted)]',
  success: 'text-emerald-600 dark:text-emerald-400',
  error: 'text-red-600 dark:text-red-400',
}

const DISMISS_THRESHOLD = 80
const MAX_DRAG = 200
const WHEEL_IDLE_RESET_MS = 250

function ToastItem({ toast }: { toast: Toast }) {
  const [dragX, setDragX] = useState(0)
  const [dragging, setDragging] = useState(false)
  const startXRef = useRef(0)
  const wheelAccumRef = useRef(0)
  const wheelResetTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(
    () => () => {
      if (wheelResetTimer.current) clearTimeout(wheelResetTimer.current)
    },
    [],
  )

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    setDragging(true)
    startXRef.current = event.clientX - dragX
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!dragging) return
    setDragX(event.clientX - startXRef.current)
  }

  function endDrag() {
    if (!dragging) return
    setDragging(false)
    if (Math.abs(dragX) > DISMISS_THRESHOLD) {
      dismissToast(toast.id)
    } else {
      setDragX(0)
    }
  }

  // Trackpad two-finger horizontal swipe surfaces as wheel events with
  // deltaX — no click/touch needed, unlike the pointer drag above.
  function handleWheel(event: WheelEvent<HTMLDivElement>) {
    if (Math.abs(event.deltaX) < Math.abs(event.deltaY)) return
    wheelAccumRef.current += event.deltaX
    const next = Math.max(-MAX_DRAG, Math.min(MAX_DRAG, wheelAccumRef.current))
    setDragX(next)

    if (Math.abs(wheelAccumRef.current) > DISMISS_THRESHOLD) {
      dismissToast(toast.id)
      return
    }
    if (wheelResetTimer.current) clearTimeout(wheelResetTimer.current)
    wheelResetTimer.current = setTimeout(() => {
      wheelAccumRef.current = 0
      setDragX(0)
    }, WHEEL_IDLE_RESET_MS)
  }

  const Icon = VARIANT_ICON[toast.variant]
  const opacity = Math.max(0, 1 - Math.abs(dragX) / MAX_DRAG)

  return (
    <div
      role={toast.variant === 'error' ? 'alert' : 'status'}
      aria-atomic="true"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onWheel={handleWheel}
      style={{
        transform: `translateX(${dragX}px)`,
        opacity,
        transition: dragging ? 'none' : 'transform 0.2s ease, opacity 0.2s ease',
        touchAction: 'pan-y',
      }}
      className={`pointer-events-auto flex min-w-0 max-w-[min(26rem,calc(100vw-2rem))] cursor-grab items-start gap-2 rounded-md border py-2.5 pr-2 pl-4 text-sm shadow-lg select-none active:cursor-grabbing motion-safe:animate-[toast-in_0.2s_ease-out] ${VARIANT_STYLES[toast.variant]}`}
    >
      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${VARIANT_ICON_COLOR[toast.variant]}`} strokeWidth={2} aria-hidden />
      <span className="min-w-0 flex-1 py-0.5 leading-5 [overflow-wrap:anywhere]">{toast.message}</span>
      <button
        type="button"
        aria-label="Fechar notificação"
        title="Fechar notificação"
        onPointerDown={(event) => event.stopPropagation()}
        onClick={() => dismissToast(toast.id)}
        className="-my-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--subtle)] hover:text-[var(--text)]"
      >
        <X className="h-4 w-4" strokeWidth={2} aria-hidden />
      </button>
    </div>
  )
}

export function ToastViewport() {
  const current = useSyncExternalStore(subscribe, getSnapshot)

  if (current.length === 0) return null

  return (
    <div className="pointer-events-none fixed right-4 bottom-24 left-4 z-50 flex flex-col items-end gap-2 sm:left-auto">
      {current.map((toast) => (
        <ToastItem key={toast.id} toast={toast} />
      ))}
    </div>
  )
}
