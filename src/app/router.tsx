import { lazy, Suspense, type ReactNode } from 'react'
import { createBrowserRouter, Navigate } from 'react-router-dom'
import { AppShell } from '../components/layout/AppShell'
import { AdminRoute } from '../components/auth/AdminRoute'
import { ProtectedRoute } from '../components/auth/ProtectedRoute'
import { RoleRoute } from '../components/auth/RoleRoute'

const pageComponents = {
  AllocationPage: lazy(() => import('../pages/AllocationPage').then((module) => ({ default: module.AllocationPage }))),
  AdminActivityPage: lazy(() => import('../pages/AdminActivityPage').then((module) => ({ default: module.AdminActivityPage }))),
  AdminApplicationsPage: lazy(() => import('../pages/AdminApplicationsPage').then((module) => ({ default: module.AdminApplicationsPage }))),
  AdminCentresPage: lazy(() => import('../pages/AdminCentresPage').then((module) => ({ default: module.AdminCentresPage }))),
  AdminDashboardPage: lazy(() => import('../pages/AdminDashboardPage').then((module) => ({ default: module.AdminDashboardPage }))),
  AdminSupportPage: lazy(() => import('../pages/AdminSupportPage').then((module) => ({ default: module.AdminSupportPage }))),
  AdminUsersPage: lazy(() => import('../pages/AdminUsersPage').then((module) => ({ default: module.AdminUsersPage }))),
  AccountPage: lazy(() => import('../pages/AccountPage').then((module) => ({ default: module.AccountPage }))),
  AnalyticsPage: lazy(() => import('../pages/AnalyticsPage').then((module) => ({ default: module.AnalyticsPage }))),
  AuthPage: lazy(() => import('../pages/AuthPage').then((module) => ({ default: module.AuthPage }))),
  DashboardPage: lazy(() => import('../pages/DashboardPage').then((module) => ({ default: module.DashboardPage }))),
  DeliveriesPage: lazy(() => import('../pages/DeliveriesPage').then((module) => ({ default: module.DeliveriesPage }))),
  DonationsPage: lazy(() => import('../pages/DonationsPage').then((module) => ({ default: module.DonationsPage }))),
  LandingPage: lazy(() => import('../pages/LandingPage').then((module) => ({ default: module.LandingPage }))),
  MyApplicationsPage: lazy(() => import('../pages/MyApplicationsPage').then((module) => ({ default: module.MyApplicationsPage }))),
  NotFoundPage: lazy(() => import('../pages/NotFoundPage').then((module) => ({ default: module.NotFoundPage }))),
  NotificationsPage: lazy(() => import('../pages/NotificationsPage').then((module) => ({ default: module.NotificationsPage }))),
  RequestAccessPage: lazy(() => import('../pages/RequestAccessPage').then((module) => ({ default: module.RequestAccessPage }))),
  ShelterInventoryPage: lazy(() => import('../pages/ShelterInventoryPage').then((module) => ({ default: module.ShelterInventoryPage }))),
  SheltersPage: lazy(() => import('../pages/SheltersPage').then((module) => ({ default: module.SheltersPage }))),
  SupportPage: lazy(() => import('../pages/SupportPage').then((module) => ({ default: module.SupportPage }))),
  VolunteersPage: lazy(() => import('../pages/VolunteersPage').then((module) => ({ default: module.VolunteersPage }))),
}

function withPageLoading(element: ReactNode) {
  return <Suspense fallback={<p role="status" className="p-6 text-sm text-ink-muted">Loading page...</p>}>{element}</Suspense>
}

export const appRouter = createBrowserRouter([
  {
    path: '/',
    element: withPageLoading(<pageComponents.LandingPage />),
  },
  {
    path: '/login',
    element: withPageLoading(<pageComponents.AuthPage />),
  },
  {
    path: '/register',
    element: withPageLoading(<pageComponents.AuthPage />),
  },
  {
    path: '/confirm',
    element: withPageLoading(<pageComponents.AuthPage />),
  },
  {
    element: <ProtectedRoute />,
    children: [
      {
        element: <AppShell />,
        children: [
          {
            element: <RoleRoute allowedGroups={['Donors', 'ShelterCoordinators', 'Volunteers', 'Admins']} pageName="the dashboard" allowDemoPreview />,
            children: [{ path: '/dashboard', element: withPageLoading(<pageComponents.DashboardPage />) }],
          },
          {
            element: <RoleRoute allowedGroups={['Donors', 'Admins']} pageName="donations" allowDemoPreview />,
            children: [{ path: '/donations', element: withPageLoading(<pageComponents.DonationsPage />) }],
          },
          {
            element: <RoleRoute allowedGroups={['ShelterCoordinators', 'Admins']} pageName="shelter requests" allowDemoPreview />,
            children: [{ path: '/shelters', element: withPageLoading(<pageComponents.SheltersPage />) }],
          },
          {
            element: <RoleRoute allowedGroups={['ShelterCoordinators', 'Admins']} pageName="shelter inventory" allowDemoPreview />,
            children: [{ path: '/inventory', element: withPageLoading(<pageComponents.ShelterInventoryPage />) }],
          },
          {
            element: <RoleRoute allowedGroups={['Admins']} pageName="smart allocation" allowDemoPreview />,
            children: [
              { path: '/allocation', element: withPageLoading(<pageComponents.AllocationPage />) },
              { path: '/allocations', element: <Navigate to="/allocation" replace /> },
            ],
          },
          {
            element: <RoleRoute allowedGroups={['Volunteers', 'Admins']} pageName="volunteer dispatch" allowDemoPreview />,
            children: [{ path: '/volunteers', element: withPageLoading(<pageComponents.VolunteersPage />) }],
          },
          {
            element: <RoleRoute allowedGroups={['Volunteers', 'ShelterCoordinators', 'Admins']} pageName="delivery tracking" allowDemoPreview />,
            children: [{ path: '/deliveries', element: withPageLoading(<pageComponents.DeliveriesPage />) }],
          },
          {
            element: <RoleRoute allowedGroups={['Admins']} pageName="impact analytics" allowDemoPreview />,
            children: [{ path: '/analytics', element: withPageLoading(<pageComponents.AnalyticsPage />) }],
          },
          { path: '/profile', element: withPageLoading(<pageComponents.AccountPage />) },
          { path: '/account', element: withPageLoading(<pageComponents.AccountPage />) },
          {
            element: <RoleRoute allowedGroups={['Donors', 'Volunteers', 'ShelterCoordinators', 'Admins']} pageName="notifications" allowDemoPreview />,
            children: [{ path: '/notifications', element: withPageLoading(<pageComponents.NotificationsPage />) }],
          },
          {
            element: <RoleRoute allowedGroups={['Donors', 'Volunteers', 'ShelterCoordinators', 'Admins']} pageName="support and messages" allowDemoPreview />,
            children: [{ path: '/support', element: withPageLoading(<pageComponents.SupportPage />) }],
          },
          { element: <RoleRoute allowedGroups={['Donors']} pageName="role access requests" allowDemoPreview />, children: [{ path: '/request-access', element: withPageLoading(<pageComponents.RequestAccessPage />) }] },
          { element: <RoleRoute allowedGroups={['Donors', 'Volunteers', 'ShelterCoordinators', 'Admins']} pageName="your applications" allowDemoPreview />, children: [{ path: '/my-applications', element: withPageLoading(<pageComponents.MyApplicationsPage />) }] },
          {
            element: <AdminRoute />,
            children: [
              { path: '/admin', element: withPageLoading(<pageComponents.AdminDashboardPage />) },
              { path: '/admin/applications', element: withPageLoading(<pageComponents.AdminApplicationsPage />) },
              { path: '/admin/users', element: withPageLoading(<pageComponents.AdminUsersPage />) },
              { path: '/admin/activity', element: withPageLoading(<pageComponents.AdminActivityPage />) },
              { path: '/admin/support', element: withPageLoading(<pageComponents.AdminSupportPage />) },
              {
                path: '/admin/centres',
                element: withPageLoading(<pageComponents.AdminCentresPage />),
              },
            ],
          },
        ],
      },
    ],
  },
  {
    path: '*',
    element: withPageLoading(<pageComponents.NotFoundPage />),
  },
])
