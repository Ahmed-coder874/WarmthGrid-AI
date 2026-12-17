import type {
  AllocationRecommendation,
  CollectionCentre,
  DonationBatch,
  Shelter,
  ShelterRequest,
} from '../types/domain'

/**
 * Deterministic Milestone 1 rule-based matching preview.
 * Produces transparent, inspectable sample recommendations using local demo state.
 * No external ML or AWS inference endpoint is called in Milestone 1.
 */
const DISTRICT_DISTANCE_KM: Record<string, Record<string, number>> = {
  'Northgate': {
    'Northgate': 2.4,
    'Central Station': 4.8,
    'Riverside': 6.9,
    'Eastwood': 8.2,
  },
  'Central Station': {
    'Northgate': 4.8,
    'Central Station': 1.9,
    'Riverside': 3.5,
    'Eastwood': 5.1,
  },
  'Riverside': {
    'Northgate': 6.9,
    'Central Station': 3.5,
    'Riverside': 2.1,
    'Eastwood': 4.4,
  },
  'Eastwood': {
    'Northgate': 8.2,
    'Central Station': 5.1,
    'Riverside': 4.4,
    'Eastwood': 2.2,
  },
}

const estimateDistance = (fromDistrict: string, toDistrict: string): number =>
  DISTRICT_DISTANCE_KM[fromDistrict]?.[toDistrict] ?? 5.5

export function buildDemoRecommendations(
  requests: ShelterRequest[],
  batches: DonationBatch[],
  shelters: Shelter[],
  centres: CollectionCentre[],
  existingDecisions: Record<string, 'approved' | 'dismissed'>,
): AllocationRecommendation[] {
  const shelterMap = new Map(shelters.map((s) => [s.id, s]))
  const centreMap = new Map(centres.map((c) => [c.id, c]))

  const openRequests = requests.filter(
    (req) => req.urgency !== 'fulfilled' && req.quantityRequested > req.quantityFulfilled,
  )

  const recommendations: AllocationRecommendation[] = []

  for (const request of openRequests) {
    const shelter = shelterMap.get(request.shelterId)
    if (!shelter) continue

    const remainingNeed = request.quantityRequested - request.quantityFulfilled
    const matchingBatches = batches.filter(
      (b) => b.category === request.category && b.quantityAvailable > 0,
    )

    if (matchingBatches.length === 0) continue

    // Score each candidate batch transparently
    let bestBatch: DonationBatch | null = null
    let bestScore = -1
    let bestDistance = 5.5
    let bestBreakdown = {
      urgencyWeight: 0,
      proximityScore: 0,
      inventoryFit: 0,
      weatherExposure: 0,
    }

    for (const batch of matchingBatches) {
      const centre = centreMap.get(batch.centreId)
      if (!centre) continue

      const distanceKm = estimateDistance(centre.district, shelter.district)
      const urgencyWeight =
        request.urgency === 'critical' ? 35 : request.urgency === 'high' ? 26 : 16
      const proximityScore = Math.max(8, Math.round(25 - distanceKm * 1.9))
      const coverageRatio = Math.min(1, batch.quantityAvailable / remainingNeed)
      const inventoryFit = Math.round(coverageRatio * 25)
      const weatherExposure =
        shelter.overnightTempC <= -4 ? 15 : shelter.overnightTempC <= 0 ? 11 : 7

      const total = Math.min(
        99,
        urgencyWeight + proximityScore + inventoryFit + weatherExposure,
      )

      if (total > bestScore) {
        bestScore = total
        bestBatch = batch
        bestDistance = distanceKm
        bestBreakdown = {
          urgencyWeight,
          proximityScore,
          inventoryFit,
          weatherExposure,
        }
      }
    }

    if (!bestBatch) continue
    const centre = centreMap.get(bestBatch.centreId)
    if (!centre) continue

    const recommendedUnits = Math.min(remainingNeed, bestBatch.quantityAvailable)
    const id = `rec-${request.id}-${bestBatch.id}`

    recommendations.push({
      id,
      requestId: request.id,
      shelterId: shelter.id,
      batchId: bestBatch.id,
      centreId: centre.id,
      category: request.category,
      recommendedUnits,
      distanceKm: bestDistance,
      priorityScore: bestScore,
      scoreBreakdown: bestBreakdown,
      rationale: `${centre.name} holds ${bestBatch.quantityAvailable} available ${request.category.toLowerCase()} ${bestDistance.toFixed(1)} km from ${shelter.name}, covering ${Math.round((recommendedUnits / remainingNeed) * 100)}% of the remaining ${remainingNeed}-unit gap under ${shelter.overnightTempC}°C overnight forecast.`,
      status: existingDecisions[id] ?? 'suggested',
    })
  }

  return recommendations.sort((a, b) => b.priorityScore - a.priorityScore)
}
