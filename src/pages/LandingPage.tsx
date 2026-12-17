import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  HeartHandshake,
  Layers,
  ShieldCheck,
  Sparkles,
  ThermometerSnowflake,
  Truck,
  Users,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { useWarmthGrid } from '../app/useWarmthGrid'
import { BrandMark } from '../components/layout/BrandMark'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { formatNumber } from '../utils/formatters'

const PROBLEM_CARDS = [
  {
    icon: Layers,
    title: 'Fragmented Donation Inventory',
    description:
      'Winter coats, blankets, and thermal kits arrive across separate community drives and drop-off centres without unified stock visibility.',
  },
  {
    icon: ThermometerSnowflake,
    title: 'Uneven Shelter Urgency',
    description:
      'Cold snaps hit warming shelters unevenly, yet requests often rely on phone trees and spreadsheets instead of real-time priority signals.',
  },
  {
    icon: Truck,
    title: 'Unmatched Last-Mile Logistics',
    description:
      'Volunteers are eager to drive relief loads, but without clear pickup-to-shelter pairings, critical warmth sits idle in storage.',
  },
]

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Log & Inspect Donations',
    description:
      'Collection centres record item categories, condition grades, sizes, and available capacity.',
    icon: HeartHandshake,
  },
  {
    step: '02',
    title: 'Track Shelter Requirements',
    description:
      'Partner shelters post prioritized winter needs with occupancy context and needed-by deadlines.',
    icon: Building2,
  },
  {
    step: '03',
    title: 'Transparent Allocation',
    description:
      'Rule-based matching previews optimal centre-to-shelter pairings with clear explainability scores.',
    icon: Sparkles,
  },
  {
    step: '04',
    title: 'Coordinate Volunteers',
    description:
      'Available couriers claim staged bundles and confirm deliveries from pending through completion.',
    icon: Users,
  },
]

const KEY_BENEFITS = [
  {
    title: 'Faster Cold-Snap Response',
    detail:
      'Prioritizes sub-zero shelter requests first so emergency thermal gear moves out before evening intake.',
  },
  {
    title: 'Zero-Blind-Spot Inventory',
    detail:
      'Separates total intake from reserved and available units across every neighborhood collection centre.',
  },
  {
    title: 'Explainable Matching Preview',
    detail:
      'Shows coordinators why a bundle was recommended using urgency, proximity, stock fit, and exposure factors.',
  },
  {
    title: 'Volunteer-Friendly Routing',
    detail:
      'Matches vehicle capacity and district coverage with ready-to-dispatch bundles.',
  },
]

export function LandingPage() {
  const {
    centres,
    donations,
    shelters,
    requests,
    volunteers,
    recommendations,
  } = useWarmthGrid()

  const availableInventory = donations.reduce(
    (sum, d) => sum + d.quantityAvailable,
    0,
  )
  const criticalCount = requests.filter(
    (r) => r.urgency === 'critical',
  ).length
  const activeVolunteers = volunteers.filter(
    (v) => v.availability !== 'off_duty',
  ).length
  const readyVolunteers = volunteers.filter(
    (v) => v.availability === 'available',
  ).length
  const completedRunsTotal = volunteers.reduce(
    (sum, v) => sum + v.completedDeliveries,
    0,
  )
  const topRecommendation = recommendations.find(
    (r) => r.status === 'suggested',
  )
  const topCentreName = topRecommendation
    ? (centres.find((c) => c.id === topRecommendation.centreId)?.name ??
      'Collection Depot')
    : null
  const topShelterName = topRecommendation
    ? (shelters.find((s) => s.id === topRecommendation.shelterId)?.name ??
      'Partner Shelter')
    : null

  return (
    <div className="min-h-screen bg-canvas text-ink">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-border-warm bg-surface/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
          <Link
            to="/"
            className="rounded-xl focus-visible:outline-2 focus-visible:outline-forest-600"
          >
            <BrandMark />
          </Link>

          <nav
            aria-label="Landing sections"
            className="hidden items-center gap-6 text-sm font-medium text-ink-muted md:flex"
          >
            <a href="#problem" className="transition hover:text-forest-700">
              Problem
            </a>
            <a href="#how-it-works" className="transition hover:text-forest-700">
              How It Works
            </a>
            <a href="#benefits" className="transition hover:text-forest-700">
              Benefits
            </a>
            <a href="#roadmap" className="transition hover:text-forest-700">
              Milestone Scope
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <Badge tone="amber" className="hidden sm:inline-flex">
              Milestone 1 Preview
            </Badge>
            <Link to="/dashboard">
              <Button variant="primary" size="md">
                Get Started
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-border-warm bg-gradient-to-b from-surface to-canvas">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-24">
          <div className="space-y-6 lg:col-span-7">
            <Badge tone="forest" dot>
              Winter-Relief Coordination Platform · Milestone 1 Foundation
            </Badge>

            <h1 className="text-4xl font-extrabold tracking-tight text-ink sm:text-5xl lg:text-[3.4rem] lg:leading-[1.08]">
              Turning donated warmth into{' '}
              <span className="text-forest-700">delivered warmth.</span>
            </h1>

            <p className="max-w-2xl text-base leading-relaxed text-ink-muted sm:text-lg">
              <strong className="font-semibold text-ink">WarmthGrid AI</strong>{' '}
              connects winter donors, neighborhood collection centres, partner
              shelters, NGOs, and volunteer couriers in a unified coordination
              hub—making inventory visible, urgency clear, and relief deliveries
              dependable.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link to="/dashboard">
                <Button variant="primary" size="lg">
                  Get Started
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Link>
              <Link to="/allocation">
                <Button variant="outline" size="lg">
                  Inspect Allocation Preview
                </Button>
              </Link>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs text-ink-subtle">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-forest-600" aria-hidden="true" />
                Interactive UI with local demo workflows
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-teal-600" aria-hidden="true" />
                Transparent Milestone 1 architecture (no fabricated backend)
              </span>
            </div>
          </div>

          {/* Preview Snapshot Card */}
          <div className="lg:col-span-5">
            <Card className="overflow-hidden border-forest-200/70 bg-surface p-6">
              <div className="flex items-center justify-between border-b border-border-warm pb-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-forest-700">
                    Coordination Snapshot
                  </p>
                  <p className="text-sm font-semibold text-ink">
                    Metro Winter Relief Network
                  </p>
                </div>
                <Badge tone="amber">Demo Data</Badge>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-3.5">
                <div className="rounded-xl bg-forest-50/70 p-3.5">
                  <p className="text-xs text-ink-muted">Available Inventory</p>
                  <p className="mt-1 text-2xl font-bold tabular-nums text-forest-800">
                    {formatNumber(availableInventory)}
                  </p>
                  <p className="text-[11px] text-forest-700">
                    Across {centres.length} centres
                  </p>
                </div>
                <div className="rounded-xl bg-amber-50 p-3.5">
                  <p className="text-xs text-ink-muted">Urgent Shelter Needs</p>
                  <p className="mt-1 text-2xl font-bold tabular-nums text-amber-700">
                    {criticalCount} Critical
                  </p>
                  <p className="text-[11px] text-amber-700">-6°C cold advisory</p>
                </div>
                <div className="rounded-xl bg-teal-50 p-3.5">
                  <p className="text-xs text-ink-muted">Active Volunteers</p>
                  <p className="mt-1 text-2xl font-bold tabular-nums text-teal-700">
                    {activeVolunteers} Active
                  </p>
                  <p className="text-[11px] text-teal-700">
                    {readyVolunteers} available · {activeVolunteers - readyVolunteers} on route
                  </p>
                </div>
                <div className="rounded-xl bg-surface-muted p-3.5">
                  <p className="text-xs text-ink-muted">Completed Runs</p>
                  <p className="mt-1 text-2xl font-bold tabular-nums text-ink">
                    {formatNumber(completedRunsTotal)}
                  </p>
                  <p className="text-[11px] text-ink-subtle">Sample season total</p>
                </div>
              </div>

              <div className="mt-5 rounded-xl border border-border-warm bg-canvas p-3.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-ink">
                    Sample Pairing Preview
                  </span>
                  <Badge tone="teal">
                    {topRecommendation
                      ? `Score ${topRecommendation.priorityScore}/100`
                      : 'All Matched'}
                  </Badge>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
                  {topRecommendation
                    ? `${topCentreName} → ${topShelterName}: ${topRecommendation.recommendedUnits} ${topRecommendation.category.toLowerCase()} staged ${topRecommendation.distanceKm.toFixed(1)} km away.`
                    : 'All open shelter requests have been paired in this local demonstration session.'}
                </p>
              </div>
            </Card>
          </div>
        </div>
      </section>

      {/* Problem Statement */}
      <section id="problem" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-teal-600">
            The Coordination Gap
          </p>
          <h2 className="mt-2 text-2xl font-bold text-ink sm:text-3xl">
            Generosity rarely fails—coordination does.
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-ink-muted sm:text-base">
            During winter cold waves, donors give generously, yet shelters still
            face shortages of the exact coats, blankets, and sleeping bags they
            need overnight.
          </p>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {PROBLEM_CARDS.map((card) => {
            const Icon = card.icon
            return (
              <Card key={card.title} hover className="p-6">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="mt-4 text-lg font-semibold text-ink">
                  {card.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                  {card.description}
                </p>
              </Card>
            )
          })}
        </div>
      </section>

      {/* How It Works */}
      <section
        id="how-it-works"
        className="border-y border-border-warm bg-surface py-16"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-forest-700">
              How It Works
            </p>
            <h2 className="mt-2 text-2xl font-bold text-ink sm:text-3xl">
              Four structured stages from drop-off to shelter handoff
            </h2>
          </div>

          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {WORKFLOW_STEPS.map((item) => {
              const Icon = item.icon
              return (
                <div
                  key={item.step}
                  className="rounded-2xl border border-border-warm bg-canvas p-5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-semibold text-teal-700">
                      STEP {item.step}
                    </span>
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-forest-50 text-forest-700">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </div>
                  </div>
                  <h3 className="mt-4 text-base font-semibold text-ink">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                    {item.description}
                  </p>
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {/* Key Benefits & Honest Milestone Scope */}
      <section id="benefits" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <p className="text-xs font-semibold uppercase tracking-wider text-forest-700">
              Key Benefits
            </p>
            <h2 className="mt-2 text-2xl font-bold text-ink sm:text-3xl">
              Built for clarity under winter pressure
            </h2>

            <div className="mt-8 grid gap-4 sm:grid-cols-2">
              {KEY_BENEFITS.map((benefit) => (
                <Card key={benefit.title} className="p-5">
                  <h3 className="text-base font-semibold text-ink">
                    {benefit.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
                    {benefit.detail}
                  </p>
                </Card>
              ))}
            </div>
          </div>

          <div id="roadmap" className="lg:col-span-5">
            <Card className="h-full border-teal-200 bg-teal-50/40 p-6">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-teal-700">
                  Honest Build Scope
                </span>
                <Badge tone="teal">Milestone 1</Badge>
              </div>
              <h3 className="mt-2 text-xl font-bold text-ink">
                Frontend Foundation First
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                This release establishes the complete responsive UI, design
                system, routing, and interactive local demonstration flows.
              </p>

              <ul className="mt-5 space-y-3 text-sm">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0 text-forest-700"
                    aria-hidden="true"
                  />
                  <span>
                    <strong>Included now:</strong> All 8 responsive pages,
                    charts, interactive demo forms, and transparent rule-based
                    allocation preview.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Clock
                    className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
                    aria-hidden="true"
                  />
                  <span>
                    <strong>Deferred to Milestone 2+:</strong> Persistent cloud
                    database, role-based authentication, AWS infrastructure, and
                    live AI optimization models.
                  </span>
                </li>
              </ul>

              <div className="mt-6">
                <Link to="/dashboard">
                  <Button variant="primary" className="w-full">
                    Open Operations Dashboard
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </Link>
              </div>
            </Card>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border-warm bg-surface py-8">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 text-xs text-ink-subtle sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <strong className="text-ink">WarmthGrid AI</strong>
            <span>·</span>
            <span>Turning donated warmth into delivered warmth.</span>
          </div>
          <p>
            Milestone 1 Frontend Foundation · Demonstration data only (no
            backend or AWS services active).
          </p>
        </div>
      </footer>
    </div>
  )
}
