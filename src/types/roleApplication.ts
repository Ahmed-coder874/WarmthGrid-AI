export type RoleApplicationType = 'Volunteer' | 'ShelterCoordinator'
export type RoleApplicationStatus = 'Pending' | 'UnderReview' | 'Approved' | 'Rejected'

export interface RoleApplication {
  id: string
  applicationType: RoleApplicationType
  status: RoleApplicationStatus
  applicantName: string
  applicantEmail: string
  phone: string
  address: string
  city: string
  district: string
  availability?: string | null
  preferredActivities?: string | null
  skillsAndExperience?: string | null
  emergencyContact?: string | null
  shelterName?: string | null
  organizationType?: string | null
  shelterCapacity?: number | null
  residentsSupported?: number | null
  contactPerson?: string | null
  registrationReference?: string | null
  additionalInformation?: string | null
  adminRemarks?: string | null
  rejectionReason?: string | null
  reviewHistoryJson: string
  createdAt: string
  updatedAt: string
  createdAtLabel: string
  reviewedAt?: string | null
}

export type RoleApplicationInput = Omit<RoleApplication, 'id' | 'status' | 'reviewHistoryJson' | 'createdAt' | 'updatedAt' | 'createdAtLabel' | 'reviewedAt' | 'adminRemarks' | 'rejectionReason'>
