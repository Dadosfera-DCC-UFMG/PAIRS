// Fade-and-rise wrapper for content entering the viewport. The visual
// definition lives in index.css (`.reveal`) so that prefers-reduced-motion can
// disable it in one place; this component only owns the trigger.

import type { CSSProperties, ElementType, ReactNode } from 'react'
import clsx from 'clsx'
import { useInView } from '../lib/useInView'

interface RevealProps {
  children: ReactNode
  /** Milliseconds to hold before starting — used to stagger sibling items. */
  delay?: number
  /** Rendered element. Use a semantic tag when the wrapper is also the section. */
  as?: ElementType
  className?: string
  id?: string
}

export function Reveal({ children, delay = 0, as: Tag = 'div', className, id }: RevealProps) {
  const [ref, inView] = useInView<HTMLElement>()

  return (
    <Tag
      ref={ref}
      id={id}
      data-visible={inView}
      className={clsx('reveal', className)}
      style={{ '--reveal-delay': `${delay}ms` } as CSSProperties}
    >
      {children}
    </Tag>
  )
}
