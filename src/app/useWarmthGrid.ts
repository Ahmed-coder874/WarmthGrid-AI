import { createContext, useContext } from 'react'
import type {
  ActivityEvent,
  AllocationRecommendation,
  CollectionCentre,
  DataViewMode,
  DeliveryTask,
  DonationBatch,
  ItemCategory,
  ItemCondition,
  Shelter,
  ShelterRequest,
  UrgencyLevel,
  Volunteer,
} from '../types/domain'

export interface NewDonationInput {
  donorName: string
  donorType: 'Individual' | 'Corporate' | 'Community Drive'
  category: ItemCategory
  itemLabel: string
  quantity: number
  condition: ItemCondition
  sizeSummary: string
  centreId: string
  notes?: string
}

export interface NewShelterRequestInput {
  shelterId: string
  category: ItemCategory
  quantityRequested: number
  urgency: Exclude<UrgencyLevel, 'fulfilled'>
  neededBy: string
  notes: string
}

export interface WarmthGridContextValue {
  // Demo data
  centres: CollectionCentre[]
  donations: DonationBatch[]
  shelters: Shelter[]
  requests: ShelterRequest[]
  volunteers: Volunteer[]
  deliveries: DeliveryTask[]
  activities: ActivityEvent[]
  recommendations: AllocationRecommendation[]

  // Operational AWS data
  operationalCentres: CollectionCentre[]
  operationalCentresLoading: boolean
  operationalCentresError: string | null

  // Application state
  dataViewMode: DataViewMode
  setDataViewMode: (mode: DataViewMode) => void

  // Demo operations
  addDonation: (input: NewDonationInput) => void
  addShelterRequest: (input: NewShelterRequestInput) => void
  approveRecommendation: (recId: string) => void
  dismissRecommendation: (recId: string) => void
  restoreDismissedRecommendations: () => void
  assignVolunteerToDelivery: (
    deliveryId: string,
    volunteerId: string,
  ) => boolean
  completeDelivery: (deliveryId: string) => void
  resetDemoState: () => void
}

export const WarmthGridContext = createContext<WarmthGridContextValue | null>(
  null,
)

export function useWarmthGrid(): WarmthGridContextValue {
  const ctx = useContext(WarmthGridContext)

  if (!ctx) {
    throw new Error(
      'useWarmthGrid must be used within a WarmthGridProvider',
    )
  }

  return ctx
}