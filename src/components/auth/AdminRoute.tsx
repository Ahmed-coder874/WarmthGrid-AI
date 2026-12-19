import { RoleRoute } from './RoleRoute'

export function AdminRoute() {
  return <RoleRoute allowedGroups={['Admins']} pageName="administration" />
}
