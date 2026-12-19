import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'
import type { RoleApplication, RoleApplicationInput } from '../types/roleApplication'
import { isLocalDemoMode } from './demoMode'

interface ContextValue {
  applications: RoleApplication[]
  addDemoApplication: (input: RoleApplicationInput, identity: { id: string; name: string; email: string }) => RoleApplication
}
const RoleApplicationsContext = createContext<ContextValue | null>(null)

export function RoleApplicationsProvider({ children }: { children: ReactNode }) {
  const [applications, setApplications] = useState<RoleApplication[]>([])
  const value = useMemo<ContextValue>(() => ({
    applications,
    addDemoApplication(input, identity) {
      if (!isLocalDemoMode()) throw new Error('Local demonstration submissions are available only in Demo Mode.')
      if (applications.some((app) => app.applicationType === input.applicationType && app.status === 'Pending' && app.applicantEmail === identity.email)) {
        throw new Error(`You already have a pending demonstration ${input.applicationType} application.`)
      }
      const now = new Date().toISOString()
      const record: RoleApplication = {
        ...input,
        id: `DEMO-${crypto.randomUUID()}`,
        status: 'Pending',
        reviewHistoryJson: JSON.stringify([{ status: 'Pending', timestamp: now, remarks: 'Local demonstration application.', actorType: 'applicant' }]),
        createdAt: now,
        updatedAt: now,
        createdAtLabel: now,
      }
      setApplications((current) => [record, ...current])
      return record
    },
  }), [applications])
  return <RoleApplicationsContext.Provider value={value}>{children}</RoleApplicationsContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useRoleApplications() {
  const value = useContext(RoleApplicationsContext)
  if (!value) throw new Error('useRoleApplications must be used inside RoleApplicationsProvider')
  return value
}
