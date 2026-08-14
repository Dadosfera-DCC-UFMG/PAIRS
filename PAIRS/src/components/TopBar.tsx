// Chrome for the two screens that exist outside a run: the landing page and
// the setup form. Both are entry points rather than working surfaces, so the
// bar carries only what's true in both places — the brand, the two
// destinations, and the theme control.
//
// Runs keep layout/AppShell instead: there the header is about a live session
// (pipeline rail, dataset id, disconnect), none of which applies here.

import { Link, NavLink } from 'react-router-dom'
import { Moon, Sun } from 'lucide-react'
import clsx from 'clsx'
import { Button } from './ui'
import { useTheme } from '../lib/theme'

const DESTINATIONS = [
  { to: '/', label: 'Sobre' },
  { to: '/app', label: 'Pipeline' },
]

export function TopBar() {
  const { resolved: theme, toggle: toggleTheme } = useTheme()

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--panel)]/85 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center gap-6 px-4 md:px-8">
        <Link to="/" className="flex items-baseline gap-2">
          <span className="font-display text-base font-semibold">PAIRS</span>
          <span className="hidden text-xs text-[var(--text-muted)] lg:inline">
            Pipeline de geração de pares LN-SQL
          </span>
        </Link>

        <nav aria-label="Navegação principal" className="ml-auto flex items-center gap-5">
          {DESTINATIONS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end
              className={({ isActive }) =>
                clsx(
                  'text-sm transition-colors',
                  isActive
                    ? 'font-medium text-[var(--text)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)]',
                )
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        {/* Deliberately quiet: a bordered button here competed with the two
            links for attention, and switching themes is a rare action. */}
        <Button
          variant="ghost"
          size="sm"
          iconOnly
          onClick={toggleTheme}
          title={theme === 'dark' ? 'Tema claro' : 'Tema escuro'}
          aria-label={theme === 'dark' ? 'Tema claro' : 'Tema escuro'}
        >
          {theme === 'dark' ? (
            <Sun className="h-4 w-4" strokeWidth={2} />
          ) : (
            <Moon className="h-4 w-4" strokeWidth={2} />
          )}
        </Button>
      </div>
    </header>
  )
}
