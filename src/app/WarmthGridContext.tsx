import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'

import type {
  ActivityEvent,
  CollectionCentre,
  DataViewMode,
  DeliveryTask,
  DonationBatch,
  Shelter,
  ShelterRequest,
  Volunteer,
} from '../types/domain'

import { buildDemoRecommendations } from '../utils/allocationEngine'
import { useAuth } from './useAuth'
import { listOperationalCentres } from '../lib/api'
import { toUserFacingError } from '../lib/apiErrors'
import { isLocalDemoMode } from './demoMode'

import {
  WarmthGridContext,
  type NewDonationInput,
  type NewShelterRequestInput,
  type WarmthGridContextValue,
} from './useWarmthGrid'

export function WarmthGridProvider({ children }: { children: ReactNode }) {
  const [centres, setCentres] = useState<CollectionCentre[]>([])
  const [donations, setDonations] = useState<DonationBatch[]>([])
  const [shelters, setShelters] = useState<Shelter[]>([])
  const [requests, setRequests] = useState<ShelterRequest[]>([])
  const [volunteers, setVolunteers] = useState<Volunteer[]>([])
  const [deliveries, setDeliveries] = useState<DeliveryTask[]>([])
  const [activities, setActivities] = useState<ActivityEvent[]>([])

  const [operationalCentres, setOperationalCentres] = useState<
    CollectionCentre[]
  >([])
  const [operationalCentresLoading, setOperationalCentresLoading] =
    useState(false)
  const [operationalCentresError, setOperationalCentresError] = useState<
    string | null
  >(null)

  const { user, loading: authLoading } = useAuth()

  const devDemoEnabled = import.meta.env.DEV && isLocalDemoMode()

  // Lazily load sample records only in Vite development Demo Mode so production
  // builds never bundle or display fabricated records.
  useEffect(() => {
    if (!import.meta.env.DEV || !isLocalDemoMode()) return
    let cancelled = false
    void import('../data/demoData').then((mod) => {
      if (cancelled) return
      setCentres(mod.DEMO_CENTRES)
      setDonations(mod.DEMO_DONATIONS)
      setShelters(mod.DEMO_SHELTERS)
      setRequests(mod.DEMO_REQUESTS)
      setVolunteers(mod.DEMO_VOLUNTEERS)
      setDeliveries(mod.DEMO_DELIVERIES)
      setActivities(mod.DEMO_ACTIVITIES)
      assignedDeliveriesRef.current = new Set(
        mod.DEMO_DELIVERIES.filter((d) => d.status !== 'pending').map((d) => d.id),
      )
      completedDeliveriesRef.current = new Set(
        mod.DEMO_DELIVERIES.filter((d) => d.status === 'completed').map((d) => d.id),
      )
      busyVolunteersRef.current = new Set(
        mod.DEMO_VOLUNTEERS.filter((v) => v.availability !== 'available').map((v) => v.id),
      )
    })
    return () => { cancelled = true }
  }, [devDemoEnabled])

  // Load real collection centres from AWS after authentication.
  // This operation is read-only.
  useEffect(() => {
    let cancelled = false

    const loadCentres = async () => {
      if (authLoading) return

      if (import.meta.env.DEV && isLocalDemoMode()) {
        setOperationalCentres([])
        setOperationalCentresError(null)
        setOperationalCentresLoading(false)
        return
      }

      if (!user) {
        setOperationalCentres([])
        setOperationalCentresError(null)
        setOperationalCentresLoading(false)
        return
      }

      setOperationalCentresLoading(true)
      setOperationalCentresError(null)

      try {
        const data = await listOperationalCentres()

        if (cancelled) return

        setOperationalCentres(
          (data ?? []) as unknown as CollectionCentre[],
        )
      } catch (error) {
        if (cancelled) return

        setOperationalCentresError(
          toUserFacingError(
            error,
            'Unable to load operational collection centres.',
          ),
        )
        setOperationalCentres([])
        console.error('Operational centres loading failed:', error)
      } finally {
        if (!cancelled) {
          setOperationalCentresLoading(false)
        }
      }
    }

    const handleCentresChanged = () => { void loadCentres() }
    window.addEventListener('warmthgrid:refresh-centres', handleCentresChanged)

    void loadCentres()

    return () => {
      cancelled = true
      window.removeEventListener('warmthgrid:refresh-centres', handleCentresChanged)
    }
  }, [user, authLoading])

  const [recDecisions, setRecDecisions] = useState<
    Record<string, 'approved' | 'dismissed'>
  >({})

  const [dataViewMode, setDataViewMode] = useState<DataViewMode>('normal')

  const seqRef = useRef(1)
  const trackingSeqRef = useRef(2620)
  const processedRecsRef = useRef<Set<string>>(new Set())
  const assignedDeliveriesRef = useRef<Set<string>>(new Set())
  const completedDeliveriesRef = useRef<Set<string>>(new Set())
  const busyVolunteersRef = useRef<Set<string>>(new Set())

  const nextId = (prefix: string): string => {
    const seq = seqRef.current++
    return `${prefix}-${Date.now()}-${seq}`
  }

  const recommendations = useMemo(
    () =>
      import.meta.env.DEV && isLocalDemoMode()
        ? buildDemoRecommendations(
            requests,
            donations,
            shelters,
            centres,
            recDecisions,
          )
        : [],
    [requests, donations, shelters, centres, recDecisions],
  )

  const addDonation = useCallback(
    (input: NewDonationInput) => {
      if (!import.meta.env.DEV || !isLocalDemoMode()) return
      const id = nextId('don')

      const newBatch: DonationBatch = {
        id,
        donorName: input.donorName.trim(),
        donorType: input.donorType,
        category: input.category,
        itemLabel: input.itemLabel.trim(),
        quantityTotal: input.quantity,
        quantityAvailable: input.quantity,
        condition: input.condition,
        sizeSummary: input.sizeSummary.trim() || 'Assorted',
        centreId: input.centreId,
        loggedAt: 'Just now (Demo)',
        notes: input.notes?.trim() || undefined,
      }

      setDonations((prev) => [newBatch, ...prev])
      setCentres((prev) =>
        prev.map((c) => {
          if (c.id !== input.centreId) return c
          const nextUsed = c.capacityUsed + input.quantity
          return {
            ...c,
            capacityUsed: nextUsed,
            status: nextUsed / c.capacityMax >= 0.85 ? 'near_capacity' : 'open',
          }
        }),
      )
      const centreName =
        centres.find((c) => c.id === input.centreId)?.name ??
        'Collection Centre'
      setActivities((prev) => [
        {
          id: nextId('act'),
          type: 'donation',
          title: `${input.quantity} ${input.category} registered (Demo)`,
          detail: `${input.donorName.trim()} · ${centreName}`,
          timestampLabel: 'Just now',
        },
        ...prev,
      ])
    },
    [centres],
  )

  const addShelterRequest = useCallback(
    (input: NewShelterRequestInput) => {
      if (!import.meta.env.DEV || !isLocalDemoMode()) return
      const id = nextId('req')
      const newReq: ShelterRequest = {
        id,
        shelterId: input.shelterId,
        category: input.category,
        quantityRequested: input.quantityRequested,
        quantityFulfilled: 0,
        urgency: input.urgency,
        neededBy: input.neededBy.trim() || 'Within 24 hours',
        notes: input.notes.trim(),
        createdAt: 'Just now (Demo)',
      }
      setRequests((prev) => [newReq, ...prev])
    },
    [],
  )

  const approveRecommendation = useCallback(
    (recId: string) => {
      if (!import.meta.env.DEV || !isLocalDemoMode()) return
      if (processedRecsRef.current.has(recId)) return
      const target = recommendations.find((r) => r.id === recId)
      if (!target || target.status !== 'suggested') return
      processedRecsRef.current.add(recId)
      setRecDecisions((prev) => ({ ...prev, [recId]: 'approved' }))
      setDonations((prev) =>
        prev.map((batch) =>
          batch.id === target.batchId
            ? {
                ...batch,
                quantityAvailable: Math.max(
                  0,
                  batch.quantityAvailable - target.recommendedUnits,
                ),
              }
            : batch,
        ),
      )
      setRequests((prev) =>
        prev.map((req) => {
          if (req.id !== target.requestId) return req
          const nextFulfilled = Math.min(
            req.quantityRequested,
            req.quantityFulfilled + target.recommendedUnits,
          )
          return {
            ...req,
            quantityFulfilled: nextFulfilled,
            urgency:
              nextFulfilled >= req.quantityRequested ? 'fulfilled' : req.urgency,
          }
        }),
      )
      const trackingCode = `WG-${trackingSeqRef.current++}`
      setDeliveries((prev) => [
        {
          id: nextId('del'),
          trackingCode,
          centreId: target.centreId,
          shelterId: target.shelterId,
          requestId: target.requestId,
          category: target.category,
          quantity: target.recommendedUnits,
          status: 'pending',
          distanceKm: target.distanceKm,
          scheduledWindow: 'Pending volunteer dispatch (Demo)',
          updatedAt: 'Just now',
        },
        ...prev,
      ])
    },
    [recommendations],
  )

  const dismissRecommendation = useCallback((recId: string) => {
    if (!import.meta.env.DEV || !isLocalDemoMode()) return
    if (processedRecsRef.current.has(recId)) return
    processedRecsRef.current.add(recId)
    setRecDecisions((prev) => ({ ...prev, [recId]: 'dismissed' }))
  }, [])

  const restoreDismissedRecommendations = useCallback(() => {
    if (!import.meta.env.DEV || !isLocalDemoMode()) return
    setRecDecisions((prev) => {
      const next: Record<string, 'approved' | 'dismissed'> = {}
      for (const [id, status] of Object.entries(prev)) {
        if (status === 'approved') next[id] = 'approved'
        else processedRecsRef.current.delete(id)
      }
      return next
    })
  }, [])

  const assignVolunteerToDelivery = useCallback(
    (deliveryId: string, volunteerId: string): boolean => {
      if (!import.meta.env.DEV || !isLocalDemoMode()) return false
      if (
        assignedDeliveriesRef.current.has(deliveryId) ||
        busyVolunteersRef.current.has(volunteerId)
      ) {
        return false
      }
      const delivery = deliveries.find((d) => d.id === deliveryId)
      const volunteer = volunteers.find((v) => v.id === volunteerId)
      if (
        !delivery ||
        delivery.status !== 'pending' ||
        !volunteer ||
        volunteer.availability !== 'available'
      ) {
        return false
      }
      assignedDeliveriesRef.current.add(deliveryId)
      busyVolunteersRef.current.add(volunteerId)
      setDeliveries((prev) =>
        prev.map((d) =>
          d.id === deliveryId && d.status === 'pending'
            ? { ...d, volunteerId, status: 'assigned', updatedAt: 'Just now' }
            : d,
        ),
      )
      setVolunteers((prev) =>
        prev.map((v) =>
          v.id === volunteerId && v.availability === 'available'
            ? { ...v, availability: 'on_delivery', activeDeliveryId: deliveryId }
            : v,
        ),
      )
      return true
    },
    [deliveries, volunteers],
  )

  const completeDelivery = useCallback(
    (deliveryId: string) => {
      if (!import.meta.env.DEV || !isLocalDemoMode()) return
      if (completedDeliveriesRef.current.has(deliveryId)) return
      const delivery = deliveries.find((d) => d.id === deliveryId)
      if (!delivery || delivery.status !== 'assigned') return
      completedDeliveriesRef.current.add(deliveryId)
      setDeliveries((prev) =>
        prev.map((d) =>
          d.id === deliveryId
            ? { ...d, status: 'completed', updatedAt: 'Just now (Demo)' }
            : d,
        ),
      )
      setCentres((prev) =>
        prev.map((c) => {
          if (c.id !== delivery.centreId) return c
          const nextUsed = Math.max(0, c.capacityUsed - delivery.quantity)
          return {
            ...c,
            capacityUsed: nextUsed,
            status: nextUsed / c.capacityMax >= 0.85 ? 'near_capacity' : 'open',
          }
        }),
      )
      if (delivery.volunteerId) {
        busyVolunteersRef.current.delete(delivery.volunteerId)
        setVolunteers((prev) =>
          prev.map((v) =>
            v.id === delivery.volunteerId
              ? {
                  ...v,
                  availability: 'available',
                  completedDeliveries: v.completedDeliveries + 1,
                  activeDeliveryId: undefined,
                }
              : v,
          ),
        )
      }
    },
    [deliveries],
  )

  const resetDemoState = useCallback(() => {
    if (!import.meta.env.DEV || !isLocalDemoMode()) return
    void import('../data/demoData').then((mod) => {
      processedRecsRef.current = new Set()
      assignedDeliveriesRef.current = new Set(
        mod.DEMO_DELIVERIES.filter((d) => d.status !== 'pending').map((d) => d.id),
      )
      completedDeliveriesRef.current = new Set(
        mod.DEMO_DELIVERIES.filter((d) => d.status === 'completed').map((d) => d.id),
      )
      busyVolunteersRef.current = new Set(
        mod.DEMO_VOLUNTEERS.filter((v) => v.availability !== 'available').map((v) => v.id),
      )
      setCentres(mod.DEMO_CENTRES)
      setDonations(mod.DEMO_DONATIONS)
      setShelters(mod.DEMO_SHELTERS)
      setRequests(mod.DEMO_REQUESTS)
      setVolunteers(mod.DEMO_VOLUNTEERS)
      setDeliveries(mod.DEMO_DELIVERIES)
      setActivities(mod.DEMO_ACTIVITIES)
      setRecDecisions({})
      setDataViewMode('normal')
    })
  }, [])

  const value = useMemo<WarmthGridContextValue>(
    () => ({
      centres,
      donations,
      shelters,
      requests,
      volunteers,
      deliveries,
      activities,
      recommendations,

      operationalCentres,
      operationalCentresLoading,
      operationalCentresError,

      dataViewMode,
      setDataViewMode,
      addDonation,
      addShelterRequest,
      approveRecommendation,
      dismissRecommendation,
      restoreDismissedRecommendations,
      assignVolunteerToDelivery,
      completeDelivery,
      resetDemoState,
    }),
    [
      centres,
      donations,
      shelters,
      requests,
      volunteers,
      deliveries,
      activities,
      recommendations,
      operationalCentres,
      operationalCentresLoading,
      operationalCentresError,
      dataViewMode,
      addDonation,
      addShelterRequest,
      approveRecommendation,
      dismissRecommendation,
      restoreDismissedRecommendations,
      assignVolunteerToDelivery,
      completeDelivery,
      resetDemoState,
    ],
  )

  return (
    <WarmthGridContext.Provider value={value}>
      {children}
    </WarmthGridContext.Provider>
  )
}
