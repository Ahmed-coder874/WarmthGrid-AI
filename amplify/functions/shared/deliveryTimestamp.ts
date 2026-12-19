const MONTH_SHORT_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const

/**
 * Formats an authoritative UTC display label for persisted Delivery records.
 */
export function formatDeliveryUpdatedAtLabel(date: Date): string {
  if (Number.isNaN(date.getTime())) {
    throw new Error('Invalid date provided for Delivery updatedAtLabel.')
  }

  const month = MONTH_SHORT_NAMES[date.getUTCMonth()]
  const day = String(date.getUTCDate()).padStart(2, '0')
  const hours = String(date.getUTCHours()).padStart(2, '0')
  const minutes = String(date.getUTCMinutes()).padStart(2, '0')
  return `${month} ${day}, ${hours}:${minutes} UTC`
}

/**
 * Builds synchronized ISO-8601 and display timestamp fields for Delivery writes.
 */
export function createDeliveryTimestamp(now: Date = new Date()): {
  nowIso: string
  updatedAtLabel: string
} {
  return {
    nowIso: now.toISOString(),
    updatedAtLabel: formatDeliveryUpdatedAtLabel(now),
  }
}
