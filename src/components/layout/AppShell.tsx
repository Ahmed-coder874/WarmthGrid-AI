import { useEffect, useState } from 'react'
import { Menu, X } from 'lucide-react'
import { Outlet } from 'react-router-dom'
import { useWarmthGrid } from '../../app/useWarmthGrid'
import { DemoNoticeBanner } from '../ui/DemoNoticeBanner'
import { StatePreviewToolbar } from '../ui/StatePreviewToolbar'
import { BrandMark } from './BrandMark'
import { SidebarNav } from './SidebarNav'

export function AppShell() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const { dataViewMode, setDataViewMode, resetDemoState } = useWarmthGrid()

  useEffect(() => {
    if (!mobileOpen) return
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false)
    }
    window.addEventListener('keydown', handleEsc)
    return () => window.removeEventListener('keydown', handleEsc)
  }, [mobileOpen])

  return (
    <div className="flex min-h-screen bg-canvas text-ink">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:sticky lg:top-0 lg:block lg:h-screen">
        <SidebarNav />
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation menu"
          className="fixed inset-0 z-50 flex lg:hidden"
        >
          <div
            className="fixed inset-0 bg-forest-900/45 backdrop-blur-[2px]"
            aria-hidden="true"
            onClick={() => setMobileOpen(false)}
          />
          <aside
            aria-label="Mobile navigation drawer"
            className="relative z-10 h-full w-72 max-w-[85vw] shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
              className="absolute top-4 right-4 rounded-lg p-1.5 text-ink-subtle hover:bg-surface-muted hover:text-ink"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
            <SidebarNav onNavigate={() => setMobileOpen(false)} />
          </aside>
        </div>
      ) : null}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-border-warm bg-surface/90 px-4 py-3 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation menu"
                aria-expanded={mobileOpen}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border-warm bg-surface text-ink hover:bg-surface-muted lg:hidden"
              >
                <Menu className="h-5 w-5" aria-hidden="true" />
              </button>
              <div className="lg:hidden">
                <BrandMark compact />
              </div>
              <span className="hidden text-xs font-medium text-ink-subtle lg:inline">
                Winter Relief Coordination Workspace · Local Browser Preview
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              <StatePreviewToolbar
                mode={dataViewMode}
                onChange={setDataViewMode}
              />
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-6 sm:px-6 lg:px-8">
          <DemoNoticeBanner compact onReset={resetDemoState} />
          <div className="animate-fade-up">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}
