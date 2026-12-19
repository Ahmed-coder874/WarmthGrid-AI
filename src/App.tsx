import { RouterProvider } from 'react-router-dom'
import { AuthProvider } from './app/AuthContext'
import { WarmthGridProvider } from './app/WarmthGridContext'
import { appRouter } from './app/router'
import { RoleApplicationsProvider } from './app/RoleApplicationsContext'

export function App() {
  return (
    <AuthProvider>
      <WarmthGridProvider>
        <RoleApplicationsProvider><RouterProvider router={appRouter} /></RoleApplicationsProvider>
      </WarmthGridProvider>
    </AuthProvider>
  )
}

export default App
