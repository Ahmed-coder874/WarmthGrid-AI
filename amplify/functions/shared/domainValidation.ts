export const VALID_ITEM_CATEGORIES = [
  'Winter Coats',
  'Thermal Blankets',
  'Thermal Innerwear',
  'Sleeping Bags',
  'Gloves & Knitwear',
  'Heating Kits',
] as const

export type ValidItemCategory = (typeof VALID_ITEM_CATEGORIES)[number]

export const VALID_DONOR_TYPES = [
  'Individual',
  'Corporate',
  'CommunityDrive',
] as const

export type ValidDonorType = (typeof VALID_DONOR_TYPES)[number]

export const VALID_ITEM_CONDITIONS = [
  'New',
  'LikeNew',
  'InspectedGood',
] as const

export type ValidItemCondition = (typeof VALID_ITEM_CONDITIONS)[number]

export const VALID_OPEN_URGENCIES = [
  'critical',
  'high',
  'moderate',
] as const

export const VALID_URGENCIES = [
  'critical',
  'high',
  'moderate',
  'fulfilled',
] as const

export type ValidUrgencyLevel = (typeof VALID_URGENCIES)[number]

export function requireValidCategory(category: string): ValidItemCategory {
  const trimmed = category.trim()
  if (!(VALID_ITEM_CATEGORIES as readonly string[]).includes(trimmed)) {
    throw new Error(`Invalid item category: ${category}`)
  }
  return trimmed as ValidItemCategory
}

export function requirePositiveInteger(
  value: number,
  fieldName: string,
  maxAllowed = 10000,
): number {
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    !Number.isInteger(value) ||
    value <= 0 ||
    value > maxAllowed
  ) {
    throw new Error(
      `${fieldName} must be a positive integer between 1 and ${maxAllowed}.`,
    )
  }
  return value
}

export function requireNonEmptyText(
  value: string | undefined | null,
  fieldName: string,
  maxLength = 500,
): string {
  const trimmed = value?.trim() ?? ''
  if (!trimmed) {
    throw new Error(`${fieldName} is required and cannot be blank.`)
  }
  if (trimmed.length > maxLength) {
    throw new Error(`${fieldName} exceeds maximum length of ${maxLength}.`)
  }
  return trimmed
}

/**
 * Produces a privacy-preserving donor display label for operational inventory views.
 */
export function formatDonorDisplayLabel(
  donorType: ValidDonorType,
  donorName: string,
): string {
  if (donorType === 'Individual') {
    return 'Individual Donor'
  }
  return donorName.trim()
}
