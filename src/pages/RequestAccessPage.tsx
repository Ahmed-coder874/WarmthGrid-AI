import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { PageHeader } from '../components/layout/PageHeader'
import { Button } from '../components/ui/Button'
import { isLocalDemoMode } from '../app/demoMode'
import { useAuth } from '../app/useAuth'
import { useRoleApplications } from '../app/RoleApplicationsContext'
import { submitRoleApplication } from '../lib/api'
import type { RoleApplicationInput, RoleApplicationType } from '../types/roleApplication'

const volunteerFields = [
  ['phone', 'Phone number', true], ['address', 'Address', true], ['city', 'City', true], ['district', 'District', true],
  ['availability', 'Availability', true], ['preferredActivities', 'Preferred volunteering activities', true], ['skillsAndExperience', 'Skills and experience', true], ['emergencyContact', 'Emergency contact', true], ['additionalInformation', 'Additional information', false],
] as const
const shelterFields = [
  ['phone', 'Phone number', true], ['shelterName', 'Shelter / organization name', true], ['organizationType', 'Organization type', true], ['address', 'Shelter address', true], ['city', 'City', true], ['district', 'District', true], ['shelterCapacity', 'Shelter capacity', true], ['residentsSupported', 'Residents supported', true], ['contactPerson', 'Contact person', true], ['registrationReference', 'Registration / reference information (optional)', false], ['additionalInformation', 'Additional information', false],
] as const

export function RequestAccessPage() {
  const demo = isLocalDemoMode()
  const { user } = useAuth()
  const { addDemoApplication } = useRoleApplications()
  const [type, setType] = useState<RoleApplicationType | null>(null)
  const [values, setValues] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [submitted, setSubmitted] = useState('')

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!type) return
    setError(''); setBusy(true)
    const data: Record<string, unknown> = { ...values, applicationType: type, applicantName: values.applicantName || user?.name || user?.username || 'Demo applicant' }
    if (type === 'ShelterCoordinator') {
      data.shelterCapacity = Number(values.shelterCapacity)
      data.residentsSupported = Number(values.residentsSupported)
    }
    try {
      let result: { id: string }
      if (demo) result = addDemoApplication({ ...data, applicantEmail: user?.email ?? 'demo@example.invalid' } as RoleApplicationInput, { id: user?.id ?? 'local-preview', name: String(data.applicantName), email: user?.email ?? 'demo@example.invalid' })
      else result = await submitRoleApplication(data as Parameters<typeof submitRoleApplication>[0])
      setSubmitted(result.id)
      setType(null); setValues({})
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The application could not be submitted. Please retry.')
    } finally { setBusy(false) }
  }

  return <div className="mx-auto max-w-4xl space-y-6">
    <PageHeader title="Request Access" description="Apply to participate as a Volunteer or Shelter Coordinator. Approval is reviewed by a WarmthGrid administrator." badgeLabel={demo ? 'Local Demo Mode' : 'Cognito Donor access required'} />
    {demo ? <p role="note" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">Demo Mode: this form stores a clearly labelled application in this browser session only. It never sends an AWS request.</p> : null}
    {submitted ? <div role="status" className="rounded-xl border border-forest-200 bg-forest-50 p-4 text-sm text-forest-950">Application submitted. Reference: <strong>{submitted}</strong>. Current status: Pending. Track it on <Link className="underline" to="/my-applications">My Applications</Link>.</div> : null}
    {!type ? <section className="grid gap-4 md:grid-cols-2">{([
      ['Volunteer', 'Support winter relief activities, delivery coordination, or community outreach.'],
      ['ShelterCoordinator', 'Request coordinator access for an existing shelter or community organization. Applying does not create a shelter record.'],
    ] as const).map(([kind, description]) => <article key={kind} className="rounded-2xl border border-border-warm bg-surface p-6"><h2 className="text-lg font-semibold">{kind === 'Volunteer' ? 'Become a Volunteer' : 'Become a Shelter Coordinator'}</h2><p className="my-3 text-sm text-ink-muted">{description}</p><Button onClick={() => { setType(kind); setError(''); setSubmitted('') }}>Apply Now</Button></article>)}</section> : <form onSubmit={(event) => void onSubmit(event)} className="space-y-5 rounded-2xl border border-border-warm bg-surface p-5 sm:p-7">
      <div className="flex items-center justify-between gap-3"><h2 className="text-lg font-semibold">{type === 'Volunteer' ? 'Volunteer application' : 'Shelter Coordinator application'}</h2><Button variant="ghost" onClick={() => setType(null)}>Choose another</Button></div>
      <p className="text-sm text-ink-muted">Applicant identity is derived from the authenticated Cognito session in Live AWS Mode.</p>
      <div className="grid gap-4 sm:grid-cols-2"><label className="space-y-1 text-sm font-medium"><span>Full name *</span><input required maxLength={120} value={values.applicantName ?? user?.name ?? user?.username ?? ''} onChange={(e) => setValues((v) => ({ ...v, applicantName: e.target.value }))} className="w-full rounded-lg border border-border-warm bg-white p-2.5" /></label><label className="space-y-1 text-sm font-medium"><span>Email (Cognito)</span><input readOnly value={user?.email ?? 'Local-only demo identity'} className="w-full rounded-lg border border-border-warm bg-surface-muted p-2.5" /></label></div>
      <div className="grid gap-4 sm:grid-cols-2">{(type === 'Volunteer' ? volunteerFields : shelterFields).map(([key, label, required]) => <label key={key} className={`space-y-1 text-sm font-medium ${['skillsAndExperience','additionalInformation','preferredActivities'].includes(key) ? 'sm:col-span-2' : ''}`}><span>{label}{required ? ' *' : ''}</span>{key === 'additionalInformation' || key === 'skillsAndExperience' || key === 'preferredActivities' ? <textarea value={values[key] ?? ''} onChange={(e) => setValues((v) => ({ ...v, [key]: e.target.value }))} required={required} maxLength={3000} rows={3} className="w-full rounded-lg border border-border-warm bg-white p-2.5" /> : <input value={values[key] ?? ''} onChange={(e) => setValues((v) => ({ ...v, [key]: e.target.value }))} type={key === 'shelterCapacity' || key === 'residentsSupported' ? 'number' : 'text'} min={key === 'shelterCapacity' || key === 'residentsSupported' ? 1 : undefined} max={key === 'shelterCapacity' ? 100000 : undefined} required={required} maxLength={240} className="w-full rounded-lg border border-border-warm bg-white p-2.5" />}</label>)}</div>
      {error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p> : null}
      <Button type="submit" disabled={busy}>{busy ? 'Submitting…' : demo ? 'Submit demo application' : 'Submit application'}</Button>
    </form>}
  </div>
}
