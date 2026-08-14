// SQL with real syntax highlighting (CodeMirror + @codemirror/lang-sql)
// instead of a plain <textarea>. Also used read-only for SQL a user can't
// edit — a syntax-highlighted block, not an input element pretending to be
// disabled, which never made sense for text that can't be typed into.

import { useEffect, useState } from 'react'
import CodeMirror from '@uiw/react-codemirror'
import { sql } from '@codemirror/lang-sql'
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { EditorView, keymap } from '@codemirror/view'
import { indentWithTab } from '@codemirror/commands'
import { tags as t } from '@lezer/highlight'

const highlightStyle = HighlightStyle.define([
  { tag: t.keyword, color: 'var(--color-brand-blue)', fontWeight: 600 },
  { tag: [t.name, t.propertyName], color: 'var(--text)' },
  { tag: [t.string, t.special(t.string)], color: 'var(--color-brand-cyan)' },
  { tag: t.number, color: '#c2410c' },
  { tag: t.comment, color: 'var(--text-muted)', fontStyle: 'italic' },
  { tag: [t.operator, t.punctuation], color: 'var(--text-muted)' },
])

const baseTheme = EditorView.theme({
  '&': { fontSize: '0.875rem', backgroundColor: 'transparent', color: 'var(--text)' },
  '.cm-content': { fontFamily: 'var(--font-mono)', padding: '0.75rem 1rem', caretColor: 'var(--text)' },
  '.cm-line': { lineHeight: '1.5rem' },
  '.cm-activeLine': { backgroundColor: 'transparent' },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { overflow: 'auto' },
  '.cm-selectionBackground, &.cm-focused .cm-selectionBackground': {
    backgroundColor: 'color-mix(in srgb, var(--color-brand-blue) 25%, transparent) !important',
  },
})

// CodeMirror defaults to its own light palette unless told otherwise —
// without this, the editor stayed light regardless of the app's theme.
function usePrefersDark(): boolean {
  const [dark, setDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches)

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = (event: MediaQueryListEvent) => setDark(event.matches)
    media.addEventListener('change', onChange)

    const root = document.documentElement
    const observer = new MutationObserver(() => {
      const override = root.dataset.theme
      if (override === 'dark') setDark(true)
      else if (override === 'light') setDark(false)
      else setDark(window.matchMedia('(prefers-color-scheme: dark)').matches)
    })
    observer.observe(root, { attributes: true, attributeFilter: ['data-theme'] })

    return () => {
      media.removeEventListener('change', onChange)
      observer.disconnect()
    }
  }, [])

  return dark
}

interface SqlEditorProps {
  id?: string
  value: string
  onChange?: (value: string) => void
  readOnly?: boolean
  minRows?: number
  maxRows?: number
  onValidateShortcut?: () => void
  'aria-describedby'?: string
}

export function SqlEditor({
  id,
  value,
  onChange,
  readOnly = false,
  minRows = 4,
  maxRows = 22,
  onValidateShortcut,
  ...rest
}: SqlEditorProps) {
  const dark = usePrefersDark()

  const extensions = [
    sql(),
    EditorView.lineWrapping,
    baseTheme,
    syntaxHighlighting(highlightStyle),
    keymap.of([indentWithTab]),
    ...(onValidateShortcut
      ? [
          keymap.of([
            {
              key: 'Mod-Enter',
              run: () => {
                onValidateShortcut()
                return true
              },
            },
          ]),
        ]
      : []),
  ]

  return (
    <div
      className={`overflow-hidden rounded-md border bg-[var(--editor)] ${
        readOnly
          ? 'border-[var(--border)]'
          : 'border-[var(--border)] transition-colors hover:border-[var(--text-muted)] focus-within:border-[var(--color-brand-blue)] focus-within:ring-2 focus-within:ring-[var(--focus-ring)]/25'
      }`}
    >
      <CodeMirror
        id={id}
        value={value}
        onChange={onChange}
        editable={!readOnly}
        readOnly={readOnly}
        theme={dark ? 'dark' : 'light'}
        minHeight={`${minRows * 1.5}rem`}
        maxHeight={`${maxRows * 1.5}rem`}
        basicSetup={{
          lineNumbers: false,
          foldGutter: false,
          highlightActiveLine: !readOnly,
          highlightActiveLineGutter: false,
          autocompletion: !readOnly,
        }}
        extensions={extensions}
        {...rest}
      />
    </div>
  )
}
