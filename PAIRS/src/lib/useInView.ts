// Scroll-driven visibility, the two shapes the landing page needs. Both are
// thin wrappers over IntersectionObserver — no animation library in this
// project, and none is warranted for "did this cross the viewport".

import { useEffect, useRef, useState, type RefObject } from 'react'

interface InViewOptions {
  /** Stop observing after the first intersection. Default true — reveals don't replay. */
  once?: boolean
  rootMargin?: string
  threshold?: number | number[]
}

/**
 * True once the element has entered the viewport. The ref is returned rather
 * than taken so callers can't forget to attach it.
 */
export function useInView<T extends Element>(
  options: InViewOptions = {},
): [RefObject<T | null>, boolean] {
  const { once = true, rootMargin = '0px 0px -10% 0px', threshold = 0 } = options
  const ref = useRef<T | null>(null)
  const [inView, setInView] = useState(false)

  useEffect(() => {
    const node = ref.current
    if (!node) return

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true)
          if (once) observer.disconnect()
        } else if (!once) {
          setInView(false)
        }
      },
      { rootMargin, threshold },
    )

    observer.observe(node)
    return () => observer.disconnect()
  }, [once, rootMargin, threshold])

  return [ref, inView]
}

/**
 * Index of the element closest to the middle of the viewport, for the
 * scrollytelling rail. The negative rootMargin shrinks the observation band to
 * the middle ~10% of the screen, so exactly one panel qualifies at a time and
 * the rail never flickers between two neighbours mid-scroll.
 *
 * Falls back to the last index scrolled past rather than resetting to 0 when
 * nothing intersects (which happens for panels taller than the band).
 */
export function useActiveIndex(count: number): [RefObject<(HTMLElement | null)[]>, number] {
  const refs = useRef<(HTMLElement | null)[]>([])
  const [active, setActive] = useState(0)

  useEffect(() => {
    const nodes = refs.current.slice(0, count).filter((n): n is HTMLElement => n !== null)
    if (nodes.length === 0) return

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          const index = refs.current.indexOf(entry.target as HTMLElement)
          if (index >= 0) setActive(index)
        }
      },
      { rootMargin: '-45% 0px -45% 0px', threshold: 0 },
    )

    nodes.forEach((node) => observer.observe(node))
    return () => observer.disconnect()
  }, [count])

  return [refs, active]
}

/** Honours the OS setting so programmatic scrolls don't animate against it. */
export function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}
