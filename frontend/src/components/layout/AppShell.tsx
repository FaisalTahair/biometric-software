import { Outlet } from 'react-router-dom'
import { useState } from 'react'

import { Header } from './Header'
import { Sidebar } from './Sidebar'

/**
 * Persistent authenticated shell.
 * Tuned for 1366x768: 60px header, 248px sidebar, scrollable content pane.
 */
export function AppShell() {
  const [mobileOpen, setMobileOpen] = useState(false)

  return (
    <div className="flex h-dvh overflow-hidden bg-slate-100">
      <Sidebar mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} />

      <div className="flex min-w-0 flex-1 flex-col">
        <Header onOpenSidebar={() => setMobileOpen(true)} />

        <main className="flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-[1440px] px-4 py-5 sm:px-5 lg:px-7 lg:py-6">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}
