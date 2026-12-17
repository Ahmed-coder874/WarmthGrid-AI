import { createBrowserRouter } from 'react-router-dom'
import { AppShell } from '../components/layout/AppShell'
import { AllocationPage } from '../pages/AllocationPage'
import { AnalyticsPage } from '../pages/AnalyticsPage'
import { DashboardPage } from '../pages/DashboardPage'
import { DeliveriesPage } from '../pages/DeliveriesPage'
import { DonationsPage } from '../pages/DonationsPage'
import { LandingPage } from '../pages/LandingPage'
import { NotFoundPage } from '../pages/NotFoundPage'
import { SheltersPage } from '../pages/SheltersPage'
import { VolunteersPage } from '../pages/VolunteersPage'

export const appRouter = createBrowserRouter([
  {
    path: '/',
    element: <LandingPage />,
  },
  {
    element: <AppShell />,
    children: [
      { path: '/dashboard', element: <DashboardPage /> },
      { path: '/donations', element: <DonationsPage /> },
      { path: '/shelters', element: <SheltersPage /> },
      { path: '/allocation', element: <AllocationPage /> },
      { path: '/volunteers', element: <VolunteersPage /> },
      { path: '/deliveries', element: <DeliveriesPage /> },
      { path: '/analytics', element: <AnalyticsPage /> },
    ],
  },
  {
    path: '*',
    element: <NotFoundPage />,
  },
])
