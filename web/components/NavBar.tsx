'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import NotificationBell from '@/components/NotificationBell'

const links = [
  { href: '/browse', label: 'Browse' },
  { href: '/requests', label: 'Requests' },
  { href: '/dashboard', label: 'Dashboard' },
  { href: '/listings', label: 'My Listings' },
  { href: '/earnings', label: 'Earnings' },
  { href: '/profile', label: 'Profile' },
]

export default function NavBar() {
  const pathname = usePathname()
  const router = useRouter()
  const [isMenuOpen, setIsMenuOpen] = useState(false)

  // Close the mobile menu whenever navigation lands on a new page --
  // the panel is rendered outside the <nav> flow, so it would otherwise
  // stay open on top of the page the user just moved to.
  useEffect(() => {
    setIsMenuOpen(false)
  }, [pathname])

  async function handleSignOut() {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push('/sign-in')
    router.refresh()
  }

  function linkClasses(href: string, extra: string) {
    const isActive = pathname.startsWith(href)
    return `rounded-lg text-sm font-medium transition-colors ${extra} ${
      isActive
        ? 'bg-emerald-50 text-emerald-800'
        : 'text-gray-500 hover:bg-gray-50 hover:text-gray-900'
    }`
  }

  return (
    <header className="border-b border-gray-200 bg-white">
      <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-4">
        <Link href="/browse" className="text-xl font-bold tracking-tight text-emerald-700">
          Rentify
        </Link>

        <div className="flex items-center gap-1">
          {/* The full link row needs ~550px of min-content width, which
              overflows a phone and makes the browser shrink the whole page to
              fit. Hide it below md and fall back to the toggle panel below. */}
          <nav className="hidden items-center gap-1 md:flex">
            {links.map(({ href, label }) => (
              <Link key={href} href={href} className={linkClasses(href, 'px-3 py-2')}>
                {label}
              </Link>
            ))}
          </nav>

          {/* Exactly one bell at every width. Two mounted copies share the
              singleton browser client, so the second one re-subscribes to a
              realtime channel the first already joined, and realtime-js
              throws "cannot add postgres_changes callbacks after subscribe()"
              -- which React turns into a full-page client-side exception. */}
          <NotificationBell />

          <button
            onClick={handleSignOut}
            className="ml-2 hidden rounded-lg px-3 py-2 text-sm font-medium text-gray-500 transition-colors hover:bg-gray-50 hover:text-gray-900 md:block"
          >
            Sign out
          </button>

          <button
            type="button"
            onClick={() => setIsMenuOpen((v) => !v)}
            aria-label={isMenuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={isMenuOpen}
            aria-controls="mobile-menu"
            data-testid="mobile-menu-toggle"
            className="rounded-lg p-2 text-gray-500 transition-colors hover:bg-gray-50 hover:text-gray-900 md:hidden"
          >
            <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              {isMenuOpen ? (
                <path d="M6 6l12 12M18 6L6 18" />
              ) : (
                <path d="M4 7h16M4 12h16M4 17h16" />
              )}
            </svg>
          </button>
        </div>
      </div>

      {isMenuOpen && (
        <nav id="mobile-menu" className="border-t border-gray-200 px-4 py-2 md:hidden">
          <div className="mx-auto flex max-w-4xl flex-col gap-0.5">
            {links.map(({ href, label }) => (
              <Link key={href} href={href} className={linkClasses(href, 'px-3 py-2.5')}>
                {label}
              </Link>
            ))}

            <button
              onClick={handleSignOut}
              className="rounded-lg px-3 py-2.5 text-left text-sm font-medium text-gray-500 transition-colors hover:bg-gray-50 hover:text-gray-900"
            >
              Sign out
            </button>
          </div>
        </nav>
      )}
    </header>
  )
}
