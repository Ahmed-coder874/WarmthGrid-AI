import { RouterProvider } from 'react-router-dom'
import { WarmthGridProvider } from './app/WarmthGridContext'
import { appRouter } from './app/router'

export function App() {
  return (
    <WarmthGridProvider>
      <RouterProvider router={appRouter} />
    </WarmthGridProvider>
  )
}

export default App
