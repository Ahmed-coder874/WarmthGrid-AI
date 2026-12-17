import type { DeliveryStatus, UrgencyLevel, VolunteerAvailability } from '../types/domain'

export const formatNumber = (value: number): string =>
  new Intl.NumberFormat('en-US').format(value)

export const formatPercent = (value: number): string =>
  `${Math.round(value)}%`

export const urgencyLabelMap: Record<UrgencyLevel, string> = {
  critical: 'Critical',
  high: 'High Priority',
  moderate: 'Moderate',
  fulfilled: 'Fulfilled',
}

export const deliveryStatusLabelMap: Record<DeliveryStatus, string> = {
  pending: 'Pending Dispatch',
  assigned: 'Volunteer Assigned',
  completed: 'Delivered',
}

export const volunteerStatusLabelMap: Record<VolunteerAvailability, string> = {
  available: 'Available',
  on_delivery: 'On Delivery',
  off_duty: 'Off Duty',
}

export const urgencyRank = (urgency: UrgencyLevel): number => {
  switch (urgency) {
    case 'critical':
      return 0
    case 'high':
      return 1
    case 'moderate':
      return 2
    case 'fulfilled':
      return 3
  }
}

export function parsePositiveInteger(
  raw: string,
  max: number,
): { value: number; error: null } | { value: null; error: string } {
  const trimmed = raw.trim()
  if (!/^\d+$/.test(trimmed)) {
    return {
      value: null,
      error: 'Quantity must be a positive whole number (no decimals or letters).',
    }
  }
  const parsed = Number(trimmed)
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    return {
      value: null,
      error: 'Quantity must be at least 1 unit.',
    }
  }
  if (parsed > max) {
    return {
      value: null,
      error: `Quantity cannot exceed ${formatNumber(max)} units in a single entry.`,
    }
  }
  return { value: parsed, error: null }
}
