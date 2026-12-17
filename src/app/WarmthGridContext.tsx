import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  DEMO_ACTIVITIES,
  DEMO_CENTRES,
  DEMO_DELIVERIES,
  DEMO_DONATIONS,
  DEMO_REQUESTS,
  DEMO_SHELTERS,
  DEMO_VOLUNTEERS,
} from '../data/demoData'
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
import {
  WarmthGridContext,
  type NewDonationInput,
  type NewShelterRequestInput,
  type WarmthGridContextValue,
} from './useWarmthGrid'

export function WarmthGridProvider({ children }: { children: ReactNode }) {
  const [centres, setCentres] = useState<CollectionCentre[]>(DEMO_CENTRES)
  const [donations, setDonations] = useState<DonationBatch[]>(DEMO_DONATIONS)
  const [shelters] = useState<Shelter[]>(DEMO_SHELTERS)
  const [requests, setRequests] = useState<ShelterRequest[]>(DEMO_REQUESTS)
  const [volunteers, setVolunteers] = useState<Volunteer[]>(DEMO_VOLUNTEERS)
  const [deliveries, setDeliveries] = useState<DeliveryTask[]>(DEMO_DELIVERIES)
  const [activities, setActivities] = useState<ActivityEvent[]>(DEMO_ACTIVITIES)
  const [recDecisions, setRecDecisions] = useState<
    Record<string, 'approved' | 'dismissed'>
  >({})
  const [dataViewMode, setDataViewMode] = useState<DataViewMode>('normal')

  // Synchronous guards prevent duplicate mutations on rapid double-clicks before React re-renders
  const seqRef = useRef(1)
  const trackingSeqRef = useRef(2620)
  const processedRecsRef = useRef<Set<string>>(new Set())
  const assignedDeliveriesRef = useRef<Set<string>>(
    new Set(
      DEMO_DELIVERIES.filter((d) => d.status !== 'pending').map((d) => d.id),
    ),
  )
  const completedDeliveriesRef = useRef<Set<string>>(
    new Set(
      DEMO_DELIVERIES.filter((d) => d.status === 'completed').map((d) => d.id),
    ),
  )
  const busyVolunteersRef = useRef<Set<string>>(
    new Set(
      DEMO_VOLUNTEERS.filter((v) => v.availability !== 'available').map(
        (v) => v.id,
      ),
    ),
  )

  const nextId = (prefix: string): string => {
    const seq = seqRef.current++
    return `${prefix}-${Date.now()}-${seq}`
  }

  const recommendations = useMemo(
    () =>
      buildDemoRecommendations(
        requests,
        donations,
        shelters,
        centres,
        recDecisions,
      ),
    [requests, donations, shelters, centres, recDecisions],
  )

  const addDonation = useCallback(
    (input: NewDonationInput) => {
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
      const id = nextId('req')
      const newReq: ShelterRequest = {
        id,
        shelterId: input.shelterId,
        category: input.category,
        quantityRequested: input.quantityRequested,
        quantityFulfilled: 0,
        urgency: input.urgency,
        neededBy: input.neededBy.trim() || 'Within 24 hours',
        notes: input.notes.trim() || 'Submitted in Milestone 1 demo workspace.',
        createdAt: 'Just now (Demo)',
      }

      setRequests((prev) => [newReq, ...prev])
      const shelterName =
        shelters.find((s) => s.id === input.shelterId)?.name ?? 'Partner Shelter'
      setActivities((prev) => [
        {
          id: nextId('act'),
          type: 'request',
          title: `${input.urgency.toUpperCase()} request from ${shelterName}`,
          detail: `${input.quantityRequested} ${input.category} requested (${newReq.neededBy}).`,
          timestampLabel: 'Just now',
        },
        ...prev,
      ])
    },
    [shelters],
  )

  const approveRecommendation = useCallback(
    (recId: string) => {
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

      const newDeliveryId = nextId('del')
      const trackingCode = `WG-${trackingSeqRef.current++}`
      const newTask: DeliveryTask = {
        id: newDeliveryId,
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
        notes: 'Staged from Smart Allocation preview workspace.',
      }

      setDeliveries((prev) => [newTask, ...prev])

      const shelterName =
        shelters.find((s) => s.id === target.shelterId)?.name ?? 'Shelter'
      setActivities((prev) => [
        {
          id: nextId('act'),
          type: 'allocation',
          title: `Allocation staged (${trackingCode}) for ${shelterName}`,
          detail: `${target.recommendedUnits} ${target.category} reserved in local demo state.`,
          timestampLabel: 'Just now',
        },
        ...prev,
      ])
    },
    [recommendations, shelters],
  )

  const dismissRecommendation = useCallback((recId: string) => {
    if (processedRecsRef.current.has(recId)) return
    processedRecsRef.current.add(recId)
    setRecDecisions((prev) => ({ ...prev, [recId]: 'dismissed' }))
  }, [])

  const restoreDismissedRecommendations = useCallback(() => {
    setRecDecisions((prev) => {
      const next: Record<string, 'approved' | 'dismissed'> = {}
      for (const [id, status] of Object.entries(prev)) {
        if (status === 'approved') {
          next[id] = 'approved'
        } else {
          processedRecsRef.current.delete(id)
        }
      }
      return next
    })
  }, [])

  const assignVolunteerToDelivery = useCallback(
    (deliveryId: string, volunteerId: string): boolean => {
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
            ? {
                ...d,
                volunteerId,
                status: 'assigned',
                scheduledWindow: 'Assigned · Ready for pickup (Demo)',
                updatedAt: 'Just now',
              }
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

      setActivities((prev) => [
        {
          id: nextId('act'),
          type: 'delivery',
          title: `${volunteer.name} assigned to ${delivery.trackingCode}`,
          detail: `${delivery.quantity} ${delivery.category} queued for pickup (Demo).`,
          timestampLabel: 'Just now',
        },
        ...prev,
      ])

      return true
    },
    [deliveries, volunteers],
  )

  const completeDelivery = useCallback(
    (deliveryId: string) => {
      if (completedDeliveriesRef.current.has(deliveryId)) return
      const delivery = deliveries.find((d) => d.id === deliveryId)
      if (!delivery || delivery.status !== 'assigned') return

      completedDeliveriesRef.current.add(deliveryId)

      setDeliveries((prev) =>
        prev.map((d) =>
          d.id === deliveryId
            ? {
                ...d,
                status: 'completed',
                updatedAt: 'Just now (Demo)',
                notes: 'Marked delivered in Milestone 1 demonstration workspace.',
              }
            : d,
        ),
      )

      // Release storage capacity at origin collection centre upon delivery completion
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

      const shelterName =
        shelters.find((s) => s.id === delivery.shelterId)?.name ?? 'Shelter'
      setActivities((prev) => [
        {
          id: nextId('act'),
          type: 'delivery',
          title: `Delivery ${delivery.trackingCode} marked completed`,
          detail: `${delivery.quantity} ${delivery.category} delivered to ${shelterName} (Demo).`,
          timestampLabel: 'Just now',
        },
        ...prev,
      ])
    },
    [deliveries, shelters],
  )

  const resetDemoState = useCallback(() => {
    processedRecsRef.current = new Set()
    assignedDeliveriesRef.current = new Set(
      DEMO_DELIVERIES.filter((d) => d.status !== 'pending').map((d) => d.id),
    )
    completedDeliveriesRef.current = new Set(
      DEMO_DELIVERIES.filter((d) => d.status === 'completed').map((d) => d.id),
    )
    busyVolunteersRef.current = new Set(
      DEMO_VOLUNTEERS.filter((v) => v.availability !== 'available').map(
        (v) => v.id,
      ),
    )
    setCentres(DEMO_CENTRES)
    setDonations(DEMO_DONATIONS)
    setRequests(DEMO_REQUESTS)
    setVolunteers(DEMO_VOLUNTEERS)
    setDeliveries(DEMO_DELIVERIES)
    setActivities(DEMO_ACTIVITIES)
    setRecDecisions({})
    setDataViewMode('normal')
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
