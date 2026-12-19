export type ItemCategory =
  | 'Winter Coats'
  | 'Thermal Blankets'
  | 'Thermal Innerwear'
  | 'Sleeping Bags'
  | 'Gloves & Knitwear'
  | 'Heating Kits'

export type UrgencyLevel = 'critical' | 'high' | 'moderate' | 'fulfilled'

export interface CentreRecord {
  id: string
  name: string
  district: string
}

export interface DonationRecord {
  id: string
  centreId: string
  category: ItemCategory
  quantityAvailable: number
}

export interface ShelterRecord {
  id: string
  name: string
  district: string
  overnightTempC: number
}

export interface ShelterRequestRecord {
  id: string
  shelterId: string
  category: ItemCategory
  quantityRequested: number
  quantityFulfilled: number
  urgency: UrgencyLevel
}

export interface ScoreBreakdown {
  urgencyWeight: number
  proximityScore: number
  inventoryFit: number
  weatherExposure: number
}

export interface ScoredRecommendation {
  id: string
  requestId: string
  shelterId: string
  donationId: string
  centreId: string
  category: ItemCategory
  recommendedUnits: number
  distanceKm: number
  priorityScore: number
  urgencyWeight: number
  proximityScore: number
  inventoryFit: number
  weatherExposure: number
  rationale: string
  status: 'suggested' | 'approved' | 'dismissed'
}

const DISTRICT_DISTANCE_KM: Record<string, Record<string, number>> = {
  Northgate: {
    Northgate: 2.4,
    'Central Station': 4.8,
    Riverside: 6.9,
    Eastwood: 8.2,
  },
  'Central Station': {
    Northgate: 4.8,
    'Central Station': 1.9,
    Riverside: 3.5,
    Eastwood: 5.1,
  },
  Riverside: {
    Northgate: 6.9,
    'Central Station': 3.5,
    Riverside: 2.1,
    Eastwood: 4.4,
  },
  Eastwood: {
    Northgate: 8.2,
    'Central Station': 5.1,
    Riverside: 4.4,
    Eastwood: 2.2,
  },
}

export function estimateDistrictDistanceKm(
  fromDistrict: string,
  toDistrict: string,
): number {
  return DISTRICT_DISTANCE_KM[fromDistrict]?.[toDistrict] ?? 5.5
}

export function scoreAllocationPair(
  request: ShelterRequestRecord,
  batch: DonationRecord,
  shelter: ShelterRecord,
  centre: CentreRecord,
): Omit<ScoredRecommendation, 'id' | 'status'> {
  const remainingNeed = Math.max(
    1,
    request.quantityRequested - request.quantityFulfilled,
  )
  const distanceKm = estimateDistrictDistanceKm(
    centre.district,
    shelter.district,
  )
  const urgencyWeight =
    request.urgency === 'critical'
      ? 35
      : request.urgency === 'high'
        ? 26
        : 16
  const proximityScore = Math.max(8, Math.round(25 - distanceKm * 1.9))
  const coverageRatio = Math.min(1, batch.quantityAvailable / remainingNeed)
  const inventoryFit = Math.round(coverageRatio * 25)
  const weatherExposure =
    shelter.overnightTempC <= -4 ? 15 : shelter.overnightTempC <= 0 ? 11 : 7

  const priorityScore = Math.min(
    99,
    urgencyWeight + proximityScore + inventoryFit + weatherExposure,
  )
  const recommendedUnits = Math.min(remainingNeed, batch.quantityAvailable)
  const coveragePct = Math.round((recommendedUnits / remainingNeed) * 100)

  return {
    requestId: request.id,
    shelterId: shelter.id,
    donationId: batch.id,
    centreId: centre.id,
    category: request.category,
    recommendedUnits,
    distanceKm,
    priorityScore,
    urgencyWeight,
    proximityScore,
    inventoryFit,
    weatherExposure,
    rationale: `${centre.name} holds ${batch.quantityAvailable} available ${request.category.toLowerCase()} ${distanceKm.toFixed(1)} km from ${shelter.name}, covering ${coveragePct}% of the remaining ${remainingNeed}-unit gap under ${shelter.overnightTempC}°C overnight forecast.`,
  }
}

export function scoreAllocationCandidates(
  requests: ShelterRequestRecord[],
  donations: DonationRecord[],
  shelters: ShelterRecord[],
  centres: CentreRecord[],
  existingStatuses: Record<string, 'suggested' | 'approved' | 'dismissed'>,
): ScoredRecommendation[] {
  const shelterMap = new Map(shelters.map((s) => [s.id, s]))
  const centreMap = new Map(centres.map((c) => [c.id, c]))

  const openRequests = requests.filter(
    (req) =>
      req.urgency !== 'fulfilled' &&
      req.quantityRequested > req.quantityFulfilled,
  )

  const recommendations: ScoredRecommendation[] = []

  for (const request of openRequests) {
    const shelter = shelterMap.get(request.shelterId)
    if (!shelter) continue

    const matchingBatches = donations.filter(
      (b) => b.category === request.category && b.quantityAvailable > 0,
    )
    if (matchingBatches.length === 0) continue

    let bestCandidate: Omit<ScoredRecommendation, 'id' | 'status'> | null = null

    for (const batch of matchingBatches) {
      const centre = centreMap.get(batch.centreId)
      if (!centre) continue

      const scored = scoreAllocationPair(request, batch, shelter, centre)
      if (!bestCandidate || scored.priorityScore > bestCandidate.priorityScore) {
        bestCandidate = scored
      }
    }

    if (!bestCandidate) continue

    const id = `rec-${request.id}-${bestCandidate.donationId}`
    recommendations.push({
      id,
      ...bestCandidate,
      status: existingStatuses[id] ?? 'suggested',
    })
  }

  return recommendations.sort((a, b) => b.priorityScore - a.priorityScore)
}
