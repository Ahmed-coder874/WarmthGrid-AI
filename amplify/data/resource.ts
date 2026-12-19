import { type ClientSchema, a, defineData } from '@aws-amplify/backend'
import { activityFeed } from '../functions/activity-feed/resource.js'
import { allocationEngine } from '../functions/allocation-engine/resource.js'
import { dispatchDelivery } from '../functions/dispatch-delivery/resource.js'
import { donationOperations } from '../functions/donation-operations/resource.js'
import { notificationOperations } from '../functions/notification-operations/resource.js'
import { roleApplications } from '../functions/role-applications/resource.js'
import { shelterOperations } from '../functions/shelter-operations/resource.js'
import { supportOperations } from '../functions/support-operations/resource.js'
import { userOperations } from '../functions/user-operations/resource.js'

const schema = a
  .schema({
    UserRole: a.enum(['admin', 'donor', 'shelter_coordinator', 'volunteer']),
    CentreStatus: a.enum(['open', 'near_capacity']),
    DonorType: a.enum(['Individual', 'Corporate', 'CommunityDrive']),
    ItemCondition: a.enum(['New', 'LikeNew', 'InspectedGood']),
    UrgencyLevel: a.enum(['critical', 'high', 'moderate', 'fulfilled']),
    VolunteerVehicle: a.enum(['CargoVan', 'Hatchback', 'SUV', 'ECargoBike']),
    VolunteerAvailability: a.enum(['available', 'on_delivery', 'off_duty']),
    DeliveryStatus: a.enum(['pending', 'assigned', 'completed']),
    AllocationStatus: a.enum(['suggested', 'approved', 'dismissed']),
    ActivityType: a.enum(['donation', 'request', 'allocation', 'delivery']),
    RoleApplicationType: a.enum(['Volunteer', 'ShelterCoordinator']),
    RoleApplicationStatus: a.enum(['Pending', 'UnderReview', 'Approved', 'Rejected']),
    RoleApplicationReviewAction: a.enum(['UnderReview', 'Approve', 'Reject']),
    DonationStatus: a.enum(['registered', 'inspected', 'available', 'allocated', 'depleted', 'cancelled']),
    SupportCategory: a.enum(['general', 'donation', 'role_access', 'shelter', 'delivery', 'account']),
    SupportStatus: a.enum(['Open', 'InProgress', 'WaitingForUser', 'Resolved', 'Closed']),
    SupportSenderRole: a.enum(['user', 'admin']),
    NotificationType: a.enum([
      'donation_registered',
      'donation_status_changed',
      'application_submitted',
      'application_approved',
      'application_rejected',
      'support_submitted',
      'support_reply',
      'admin_announcement',
      'account_security',
    ]),
    NotificationEmailStatus: a.enum(['sent', 'skipped_unconfigured', 'failed', 'not_applicable']),

    User: a
      .model({
        email: a
          .string()
          .required()
          .authorization((allow) => [
            allow.ownerDefinedIn('ownerId').identityClaim('sub').to(['read']),
            allow.group('Admins').to(['create', 'read', 'update', 'delete']),
          ]),
        displayName: a.string().required(),
        role: a
          .ref('UserRole')
          .required()
          .authorization((allow) => [
            allow.ownerDefinedIn('ownerId').identityClaim('sub').to(['read']),
            allow.group('Admins').to(['create', 'read', 'update', 'delete']),
          ]),
        ownerId: a
          .string()
          .required()
          .authorization((allow) => [
            allow.ownerDefinedIn('ownerId').identityClaim('sub').to(['read']),
            allow.group('Admins').to(['create', 'read', 'update', 'delete']),
          ]),
        shelterId: a.id().authorization((allow) => [
          allow.ownerDefinedIn('ownerId').identityClaim('sub').to(['read']),
          allow.group('Admins').to(['create', 'read', 'update', 'delete']),
        ]),
        volunteerId: a.id().authorization((allow) => [
          allow.ownerDefinedIn('ownerId').identityClaim('sub').to(['read']),
          allow.group('Admins').to(['create', 'read', 'update', 'delete']),
        ]),
        centreId: a.id().authorization((allow) => [
          allow.ownerDefinedIn('ownerId').identityClaim('sub').to(['read']),
          allow.group('Admins').to(['create', 'read', 'update', 'delete']),
        ]),
        phoneMasked: a.string(),
        isActive: a
          .boolean()
          .required()
          .authorization((allow) => [
            allow.ownerDefinedIn('ownerId').identityClaim('sub').to(['read']),
            allow.group('Admins').to(['create', 'read', 'update', 'delete']),
          ]),
      })
      .secondaryIndexes((index) => [
        index('role').name('byRole'),
        index('email').name('byEmail'),
      ])
      .authorization((allow) => [
        allow.ownerDefinedIn('ownerId').identityClaim('sub').to(['read', 'update']),
        allow.group('Admins').to(['create', 'read', 'update', 'delete']),
      ]),

    CollectionCentre: a
      .model({
        name: a.string().required(),
        district: a.string().required(),
        address: a.string().required(),
        capacityUsed: a
          .integer()
          .required()
          .authorization((allow) => [
            allow
              .groups(['Donors', 'ShelterCoordinators', 'Volunteers'])
              .to(['read']),
            allow.group('Admins').to(['create', 'read', 'update', 'delete']),
          ]),
        capacityMax: a
          .integer()
          .required()
          .authorization((allow) => [
            allow
              .groups(['Donors', 'ShelterCoordinators', 'Volunteers'])
              .to(['read']),
            allow.group('Admins').to(['create', 'read', 'update', 'delete']),
          ]),
        operatingHours: a.string().required(),
        leadName: a.string().required(),
        adminUserId: a.string().authorization((allow) => [
          allow.group('Admins').to(['create', 'read', 'update', 'delete']),
        ]),
        status: a
          .ref('CentreStatus')
          .required()
          .authorization((allow) => [
            allow
              .groups(['Donors', 'ShelterCoordinators', 'Volunteers'])
              .to(['read']),
            allow.group('Admins').to(['create', 'read', 'update', 'delete']),
          ]),
        donations: a.hasMany('Donation', 'centreId'),
        deliveries: a.hasMany('Delivery', 'centreId'),
      })
      .secondaryIndexes((index) => [
        index('district').name('byDistrict'),
        index('status').name('byStatus'),
      ])
      .disableOperations(['subscriptions'])
      .authorization((allow) => [
        allow
          .groups(['Donors', 'ShelterCoordinators', 'Volunteers'])
          .to(['read']),
        allow.group('Admins').to(['create', 'read', 'update', 'delete']),
      ]),

    Donation: a
      .model({
        donorUserId: a.string().authorization((allow) => [
          allow
            .ownerDefinedIn('donorUserId')
            .identityClaim('sub')
            .to(['read']),
          allow.group('Admins').to(['read', 'update', 'delete']),
        ]),
        donorName: a
          .string()
          .required()
          .authorization((allow) => [
            allow
              .ownerDefinedIn('donorUserId')
              .identityClaim('sub')
              .to(['read']),
            allow.group('Admins').to(['read', 'update', 'delete']),
          ]),
        donorDisplayLabel: a.string().authorization((allow) => [
          allow
            .ownerDefinedIn('donorUserId')
            .identityClaim('sub')
            .to(['read']),
          allow.group('Admins').to(['read', 'update', 'delete']),
        ]),
        donorType: a.ref('DonorType').required(),
        category: a.string().required(),
        itemLabel: a.string().required(),
        quantityTotal: a
          .integer()
          .required()
          .authorization((allow) => [
            allow
              .ownerDefinedIn('donorUserId')
              .identityClaim('sub')
              .to(['read']),
            allow.group('Admins').to(['read', 'update', 'delete']),
          ]),
        quantityAvailable: a
          .integer()
          .required()
          .authorization((allow) => [
            allow
              .ownerDefinedIn('donorUserId')
              .identityClaim('sub')
              .to(['read']),
            allow.group('Admins').to(['read', 'update', 'delete']),
          ]),
        condition: a.ref('ItemCondition').required(),
        sizeSummary: a.string().required(),
        centreId: a.id().required(),
        centre: a.belongsTo('CollectionCentre', 'centreId'),
        loggedAt: a.string().required(),
        status: a.ref('DonationStatus').authorization((allow) => [
          allow.ownerDefinedIn('donorUserId').identityClaim('sub').to(['read']),
          allow.group('Admins').to(['read', 'update', 'delete']),
        ]),
        unit: a.string().authorization((allow) => [
          allow.ownerDefinedIn('donorUserId').identityClaim('sub').to(['read']),
          allow.group('Admins').to(['read', 'update', 'delete']),
        ]),
        dropoffDetails: a.string().authorization((allow) => [
          allow.ownerDefinedIn('donorUserId').identityClaim('sub').to(['read']),
          allow.group('Admins').to(['read', 'update', 'delete']),
        ]),
        cancelledAt: a.datetime().authorization((allow) => [
          allow.ownerDefinedIn('donorUserId').identityClaim('sub').to(['read']),
          allow.group('Admins').to(['read', 'update', 'delete']),
        ]),
        cancellationReason: a.string().authorization((allow) => [
          allow.ownerDefinedIn('donorUserId').identityClaim('sub').to(['read']),
          allow.group('Admins').to(['read', 'update', 'delete']),
        ]),
        notes: a.string().authorization((allow) => [
          allow
            .ownerDefinedIn('donorUserId')
            .identityClaim('sub')
            .to(['read']),
          allow.group('Admins').to(['read', 'update', 'delete']),
        ]),
        allocations: a.hasMany('Allocation', 'donationId'),
      })
      .secondaryIndexes((index) => [
        index('centreId')
          .sortKeys(['quantityAvailable'])
          .name('byCentre')
          .queryField('listDonationByCentreId'),
        index('category')
          .sortKeys(['quantityAvailable'])
          .name('byCategory')
          .queryField('listDonationByCategory'),
        index('donorUserId').name('byDonor'),
      ])
      // Direct client create disabled: must go through registerDonation Lambda; coordinators read via listOperationalDonations.
      .disableOperations(['create', 'subscriptions'])
      .authorization((allow) => [
        allow
          .ownerDefinedIn('donorUserId')
          .identityClaim('sub')
          .to(['read']),
        allow.group('Admins').to(['read', 'update', 'delete']),
      ]),

    Shelter: a
      .model({
        name: a
          .string()
          .required()
          .authorization((allow) => [
            allow
              .ownerDefinedIn('coordinatorUserId')
              .identityClaim('sub')
              .to(['read']),
            allow.group('Admins').to(['create', 'read', 'update', 'delete']),
          ]),
        district: a
          .string()
          .required()
          .authorization((allow) => [
            allow
              .ownerDefinedIn('coordinatorUserId')
              .identityClaim('sub')
              .to(['read']),
            allow.group('Admins').to(['create', 'read', 'update', 'delete']),
          ]),
        address: a.string().required(),
        currentOccupancy: a.integer().required(),
        bedCapacity: a
          .integer()
          .required()
          .authorization((allow) => [
            allow
              .ownerDefinedIn('coordinatorUserId')
              .identityClaim('sub')
              .to(['read']),
            allow.group('Admins').to(['create', 'read', 'update', 'delete']),
          ]),
        overnightTempC: a
          .float()
          .required()
          .authorization((allow) => [
            allow
              .ownerDefinedIn('coordinatorUserId')
              .identityClaim('sub')
              .to(['read']),
            allow.group('Admins').to(['create', 'read', 'update', 'delete']),
          ]),
        contactName: a.string().required(),
        coordinatorUserId: a.string().authorization((allow) => [
          allow
            .ownerDefinedIn('coordinatorUserId')
            .identityClaim('sub')
            .to(['read']),
          // Direct updates/clears blocked by AppSync pipeline guard; delete preserved for Admins deleting shelters.
          allow.group('Admins').to(['create', 'read', 'delete']),
        ]),
        verifiedPartner: a
          .boolean()
          .required()
          .authorization((allow) => [
            allow
              .ownerDefinedIn('coordinatorUserId')
              .identityClaim('sub')
              .to(['read']),
            allow.group('Admins').to(['create', 'read', 'update', 'delete']),
          ]),
        ownershipVersion: a.integer().authorization((allow) => [
          allow
            .ownerDefinedIn('coordinatorUserId')
            .identityClaim('sub')
            .to(['read']),
          allow.group('Admins').to(['create', 'read', 'delete']),
        ]),
        reassignmentInProgress: a.boolean().authorization((allow) => [
          allow
            .ownerDefinedIn('coordinatorUserId')
            .identityClaim('sub')
            .to(['read']),
          allow.group('Admins').to(['create', 'read', 'delete']),
        ]),
        reassignmentTargetCoordinatorUserId: a
          .string()
          .authorization((allow) => [
            allow.group('Admins').to(['read', 'delete']),
          ]),
        reassignmentLockToken: a.string().authorization((allow) => [
          allow.group('Admins').to(['read', 'delete']),
        ]),
        reassignmentStartedAt: a.string().authorization((allow) => [
          allow.group('Admins').to(['read', 'delete']),
        ]),
        reassignmentActorUserId: a.string().authorization((allow) => [
          allow.group('Admins').to(['read', 'delete']),
        ]),
        reassignmentFailedAt: a.string().authorization((allow) => [
          allow.group('Admins').to(['read', 'delete']),
        ]),
        reassignmentFailureReason: a.string().authorization((allow) => [
          allow.group('Admins').to(['read', 'delete']),
        ]),
        lastReassignedAt: a.string().authorization((allow) => [
          allow
            .ownerDefinedIn('coordinatorUserId')
            .identityClaim('sub')
            .to(['read']),
          allow.group('Admins').to(['read', 'delete']),
        ]),
        requests: a.hasMany('ShelterRequest', 'shelterId'),
        deliveries: a.hasMany('Delivery', 'shelterId'),
      })
      .secondaryIndexes((index) => [
        index('district').name('byDistrict'),
        index('coordinatorUserId').name('byCoordinator'),
      ])
      .authorization((allow) => [
        allow
          .ownerDefinedIn('coordinatorUserId')
          .identityClaim('sub')
          .to(['read', 'update']),
        allow.group('Admins').to(['create', 'read', 'update', 'delete']),
      ]),

    ShelterRequest: a
      .model({
        shelterId: a.id().required(),
        shelter: a.belongsTo('Shelter', 'shelterId'),
        // Denormalized from Shelter.coordinatorUserId (Cognito sub); maintained by shelterOperations and reassignment Lambdas.
        shelterCoordinatorUserId: a.string().authorization((allow) => [
          allow
            .ownerDefinedIn('shelterCoordinatorUserId')
            .identityClaim('sub')
            .to(['read']),
          allow.group('Admins').to(['read', 'delete']),
        ]),
        // Immutable Admin-visible audit attribution; never used for active coordinator ownership authorization.
        createdByUserId: a.string().authorization((allow) => [
          allow.group('Admins').to(['read', 'delete']),
        ]),
        category: a.string().required(),
        quantityRequested: a.integer().required(),
        quantityFulfilled: a.integer().required(),
        urgency: a.ref('UrgencyLevel').required(),
        neededBy: a.string().required(),
        notes: a.string().required(),
        createdAtLabel: a.string().required(),
        allocations: a.hasMany('Allocation', 'requestId'),
        deliveries: a.hasMany('Delivery', 'requestId'),
      })
      .secondaryIndexes((index) => [
        index('shelterId').name('byShelter'),
        index('urgency').name('byUrgency'),
        index('category').name('byCategory'),
        index('shelterCoordinatorUserId').name('byCoordinator'),
      ])
      // Direct client create/update disabled: must use trusted submitShelterRequest / editShelterRequest Lambdas.
      .disableOperations(['create', 'update', 'subscriptions'])
      .authorization((allow) => [
        allow
          .ownerDefinedIn('shelterCoordinatorUserId')
          .identityClaim('sub')
          .to(['read']),
        allow.group('Admins').to(['read', 'delete']),
      ]),

    Volunteer: a
      .model({
        userId: a.string().authorization((allow) => [
          allow.ownerDefinedIn('userId').identityClaim('sub').to(['read']),
          allow.group('Admins').to(['create', 'read', 'update', 'delete']),
        ]),
        name: a.string().required(),
        zone: a.string().required(),
        vehicleType: a
          .ref('VolunteerVehicle')
          .required()
          .authorization((allow) => [
            allow.ownerDefinedIn('userId').identityClaim('sub').to(['read']),
            allow.group('Admins').to(['create', 'read', 'delete']),
          ]),
        maxUnitsCapacity: a
          .integer()
          .required()
          .authorization((allow) => [
            allow.ownerDefinedIn('userId').identityClaim('sub').to(['read']),
            allow.group('Admins').to(['create', 'read', 'delete']),
          ]),
        availability: a
          .ref('VolunteerAvailability')
          .required()
          .authorization((allow) => [
            allow.ownerDefinedIn('userId').identityClaim('sub').to(['read']),
            allow.group('Admins').to(['create', 'read', 'delete']),
          ]),
        completedDeliveries: a
          .integer()
          .required()
          .authorization((allow) => [
            allow.ownerDefinedIn('userId').identityClaim('sub').to(['read']),
            allow.group('Admins').to(['create', 'read', 'delete']),
          ]),
        phoneMasked: a.string().required(),
        activeDeliveryId: a.id().authorization((allow) => [
          allow.ownerDefinedIn('userId').identityClaim('sub').to(['read']),
          allow.group('Admins').to(['create', 'read', 'delete']),
        ]),
        deliveries: a.hasMany('Delivery', 'volunteerId'),
      })
      .secondaryIndexes((index) => [
        index('availability').name('byAvailability'),
        index('userId').name('byUser'),
      ])
      .authorization((allow) => [
        allow.ownerDefinedIn('userId').identityClaim('sub').to(['read', 'update']),
        allow.group('Admins').to(['create', 'read', 'update', 'delete']),
      ]),

    Allocation: a
      .model({
        requestId: a.id().required(),
        request: a.belongsTo('ShelterRequest', 'requestId'),
        shelterId: a.id().required(),
        // Denormalized from Shelter.coordinatorUserId (Cognito sub); updated only by allocationEngine and reassignShelterCoordinator.
        shelterCoordinatorUserId: a.string().authorization((allow) => [
          allow
            .ownerDefinedIn('shelterCoordinatorUserId')
            .identityClaim('sub')
            .to(['read']),
          allow.group('Admins').to(['create', 'read', 'delete']),
        ]),
        donationId: a.id().required(),
        donation: a.belongsTo('Donation', 'donationId'),
        centreId: a.id().required(),
        category: a.string().required(),
        recommendedUnits: a.integer().required(),
        distanceKm: a.float().required(),
        priorityScore: a.integer().required(),
        urgencyWeight: a.integer().required(),
        proximityScore: a.integer().required(),
        inventoryFit: a.integer().required(),
        weatherExposure: a.integer().required(),
        rationale: a.string().required(),
        status: a.ref('AllocationStatus').required(),
        approvedByUserId: a.string().authorization((allow) => [
          allow.group('Admins').to(['create', 'read', 'update', 'delete']),
        ]),
        deliveryId: a.id(),
      })
      .secondaryIndexes((index) => [
        index('status').name('byStatus'),
        index('requestId').name('byRequest'),
        index('shelterId').name('byShelter'),
        index('shelterCoordinatorUserId').name('byCoordinator'),
      ])
      // Direct client create disabled: Allocations are created atomically via stageAllocation.
      .disableOperations(['create', 'subscriptions'])
      .authorization((allow) => [
        allow
          .ownerDefinedIn('shelterCoordinatorUserId')
          .identityClaim('sub')
          .to(['read']),
        allow.group('Admins').to(['read', 'update', 'delete']),
      ]),

    Delivery: a
      .model({
        trackingCode: a
          .string()
          .required()
          .authorization((allow) => [
            allow
              .ownerDefinedIn('assignedVolunteerUserId')
              .identityClaim('sub')
              .to(['read']),
            allow
              .ownerDefinedIn('shelterCoordinatorUserId')
              .identityClaim('sub')
              .to(['read']),
            allow.group('Admins').to(['read', 'delete']),
          ]),
        centreId: a
          .id()
          .required()
          .authorization((allow) => [
            allow
              .ownerDefinedIn('assignedVolunteerUserId')
              .identityClaim('sub')
              .to(['read']),
            allow
              .ownerDefinedIn('shelterCoordinatorUserId')
              .identityClaim('sub')
              .to(['read']),
            allow.group('Admins').to(['read', 'delete']),
          ]),
        centre: a.belongsTo('CollectionCentre', 'centreId'),
        shelterId: a
          .id()
          .required()
          .authorization((allow) => [
            allow
              .ownerDefinedIn('assignedVolunteerUserId')
              .identityClaim('sub')
              .to(['read']),
            allow
              .ownerDefinedIn('shelterCoordinatorUserId')
              .identityClaim('sub')
              .to(['read']),
            allow.group('Admins').to(['read', 'delete']),
          ]),
        shelter: a.belongsTo('Shelter', 'shelterId'),
        // Denormalized from Shelter.coordinatorUserId (Cognito sub); updated only by allocationEngine and reassignShelterCoordinator.
        shelterCoordinatorUserId: a.string().authorization((allow) => [
          allow
            .ownerDefinedIn('shelterCoordinatorUserId')
            .identityClaim('sub')
            .to(['read']),
          allow.group('Admins').to(['read', 'delete']),
        ]),
        requestId: a.id().authorization((allow) => [
          allow
            .ownerDefinedIn('assignedVolunteerUserId')
            .identityClaim('sub')
            .to(['read']),
          allow
            .ownerDefinedIn('shelterCoordinatorUserId')
            .identityClaim('sub')
            .to(['read']),
          allow.group('Admins').to(['read', 'delete']),
        ]),
        request: a.belongsTo('ShelterRequest', 'requestId'),
        allocationId: a.id().authorization((allow) => [
          allow
            .ownerDefinedIn('assignedVolunteerUserId')
            .identityClaim('sub')
            .to(['read']),
          allow
            .ownerDefinedIn('shelterCoordinatorUserId')
            .identityClaim('sub')
            .to(['read']),
          allow.group('Admins').to(['read', 'delete']),
        ]),
        category: a
          .string()
          .required()
          .authorization((allow) => [
            allow
              .ownerDefinedIn('assignedVolunteerUserId')
              .identityClaim('sub')
              .to(['read']),
            allow
              .ownerDefinedIn('shelterCoordinatorUserId')
              .identityClaim('sub')
              .to(['read']),
            allow.group('Admins').to(['read', 'delete']),
          ]),
        quantity: a
          .integer()
          .required()
          .authorization((allow) => [
            allow
              .ownerDefinedIn('assignedVolunteerUserId')
              .identityClaim('sub')
              .to(['read']),
            allow
              .ownerDefinedIn('shelterCoordinatorUserId')
              .identityClaim('sub')
              .to(['read']),
            allow.group('Admins').to(['read', 'delete']),
          ]),
        volunteerId: a.id().authorization((allow) => [
          allow
            .ownerDefinedIn('assignedVolunteerUserId')
            .identityClaim('sub')
            .to(['read']),
          allow
            .ownerDefinedIn('shelterCoordinatorUserId')
            .identityClaim('sub')
            .to(['read']),
          allow.group('Admins').to(['read', 'delete']),
        ]),
        volunteer: a.belongsTo('Volunteer', 'volunteerId'),
        assignedVolunteerUserId: a.string().authorization((allow) => [
          allow
            .ownerDefinedIn('assignedVolunteerUserId')
            .identityClaim('sub')
            .to(['read']),
          allow.group('Admins').to(['read', 'delete']),
        ]),
        status: a
          .ref('DeliveryStatus')
          .required()
          .authorization((allow) => [
            allow
              .ownerDefinedIn('assignedVolunteerUserId')
              .identityClaim('sub')
              .to(['read']),
            allow
              .ownerDefinedIn('shelterCoordinatorUserId')
              .identityClaim('sub')
              .to(['read']),
            allow.group('Admins').to(['read', 'delete']),
          ]),
        distanceKm: a.float().required(),
        scheduledWindow: a.string().required(),
        updatedAtLabel: a.string().required(),
        notes: a.string(),
      })
      .secondaryIndexes((index) => [
        index('status').name('byStatus'),
        index('volunteerId').name('byVolunteer'),
        index('shelterId').name('byShelter'),
        index('trackingCode').name('byTrackingCode'),
        index('shelterCoordinatorUserId').name('byCoordinator'),
      ])
      // Direct client create disabled: Deliveries are created atomically via stageAllocation; state transitions use dispatchDelivery Lambdas.
      .disableOperations(['create', 'subscriptions'])
      .authorization((allow) => [
        allow
          .ownerDefinedIn('assignedVolunteerUserId')
          .identityClaim('sub')
          .to(['read']),
        allow
          .ownerDefinedIn('shelterCoordinatorUserId')
          .identityClaim('sub')
          .to(['read']),
        allow.group('Admins').to(['read', 'update', 'delete']),
      ]),

    ActivityLog: a
      .model({
        type: a.ref('ActivityType').required(),
        title: a.string().required(),
        detail: a.string().required(),
        // Mandatory caller Cognito sub; only Lambdas write ActivityLog and non-Admins read sanitized listActivityFeed.
        actorUserId: a.string().required(),
        relatedEntityId: a.id(),
        timestampLabel: a.string().required(),
        feedScope: a.string().required(),
        createdAt: a.datetime().required(),
      })
      .secondaryIndexes((index) => [
        index('type')
          .sortKeys(['createdAt'])
          .name('byType')
          .queryField('listActivityLogByType'),
        index('feedScope')
          .sortKeys(['createdAt'])
          .name('byFeedChronological')
          .queryField('listActivityLogChronological'),
      ])
      .disableOperations(['create', 'update', 'delete', 'subscriptions'])
      .authorization((allow) => [allow.group('Admins').to(['read'])]),

    // Applications are written and reviewed only by the trusted role-applications Lambda.
    // Applicants use the scoped custom query; only Admins have direct model read access.
    RoleApplication: a
      .model({
        recordType: a.string(),
        applicationType: a.ref('RoleApplicationType').required(),
        status: a.ref('RoleApplicationStatus').required(),
        applicantUserId: a.string().required(),
        applicantUsername: a.string(),
        applicantName: a.string().required(),
        applicantEmail: a.string().required(),
        phone: a.string().required(),
        address: a.string().required(),
        city: a.string().required(),
        district: a.string().required(),
        availability: a.string(),
        preferredActivities: a.string(),
        skillsAndExperience: a.string(),
        emergencyContact: a.string(),
        shelterName: a.string(),
        organizationType: a.string(),
        shelterCapacity: a.integer(),
        residentsSupported: a.integer(),
        contactPerson: a.string(),
        registrationReference: a.string(),
        additionalInformation: a.string(),
        adminRemarks: a.string(),
        rejectionReason: a.string(),
        reviewHistoryJson: a.string().required(),
        createdAtSortKey: a.string().required(),
        reviewedAt: a.datetime(),
        reviewedByUserId: a.string(),
        adminScope: a.string().required(),
        reviewLockToken: a.string(),
        reviewLockAt: a.float(),
      })
      .secondaryIndexes((index) => [
        index('applicantUserId').sortKeys(['createdAtSortKey']).name('byApplicant'),
        index('adminScope').sortKeys(['createdAtSortKey']).name('byAdmin'),
      ])
      .disableOperations(['create', 'update', 'delete', 'subscriptions'])
      .authorization((allow) => [allow.group('Admins').to(['read'])]),

    // In-app support conversations managed exclusively by supportOperations Lambda.
    SupportTicket: a
      .model({
        recordType: a.string().required(),
        requesterUserId: a.string().required(),
        requesterName: a.string().required(),
        requesterEmail: a.string().required(),
        requesterRole: a.string().required(),
        category: a.ref('SupportCategory').required(),
        subject: a.string().required(),
        status: a.ref('SupportStatus').required(),
        assignedAdminUserId: a.string(),
        messageCount: a.integer().required(),
        lastMessageAt: a.datetime().required(),
        adminScope: a.string().required(),
        ticketId: a.string(),
      })
      .secondaryIndexes((index) => [
        index('requesterUserId').sortKeys(['lastMessageAt']).name('byRequester'),
        index('adminScope').sortKeys(['lastMessageAt']).name('byAdmin'),
      ])
      .disableOperations(['create', 'update', 'delete', 'subscriptions'])
      .authorization((allow) => [allow.group('Admins').to(['read'])]),

    SupportMessage: a
      .model({
        ticketId: a.id().required(),
        senderUserId: a.string().required(),
        senderName: a.string().required(),
        senderRole: a.ref('SupportSenderRole').required(),
        body: a.string().required(),
        createdAt: a.datetime().required(),
      })
      .secondaryIndexes((index) => [
        index('ticketId').sortKeys(['createdAt']).name('byTicket'),
      ])
      .disableOperations(['create', 'update', 'delete', 'subscriptions'])
      .authorization((allow) => [allow.group('Admins').to(['read'])]),

    Notification: a
      .model({
        recipientUserId: a.string().required(),
        type: a.ref('NotificationType').required(),
        title: a.string().required(),
        message: a.string().required(),
        linkPath: a.string(),
        isRead: a.boolean().required(),
        readAt: a.datetime(),
        dedupeKey: a.string(),
        relatedEntityId: a.string(),
        emailStatus: a.ref('NotificationEmailStatus').required(),
        createdAt: a.datetime().required(),
      })
      .secondaryIndexes((index) => [
        index('recipientUserId').sortKeys(['createdAt']).name('byRecipient'),
      ])
      .disableOperations(['create', 'update', 'delete', 'subscriptions'])
      .authorization((allow) => [allow.group('Admins').to(['read'])]),

    AllocationRecommendationOutput: a.customType({
      id: a.string().required(),
      requestId: a.string().required(),
      shelterId: a.string().required(),
      donationId: a.string().required(),
      centreId: a.string().required(),
      category: a.string().required(),
      recommendedUnits: a.integer().required(),
      distanceKm: a.float().required(),
      priorityScore: a.integer().required(),
      urgencyWeight: a.integer().required(),
      proximityScore: a.integer().required(),
      inventoryFit: a.integer().required(),
      weatherExposure: a.integer().required(),
      rationale: a.string().required(),
      status: a.string().required(),
    }),

    StageAllocationResult: a.customType({
      success: a.boolean().required(),
      allocationId: a.string().required(),
      deliveryId: a.string().required(),
      trackingCode: a.string().required(),
      message: a.string().required(),
    }),

    DispatchResult: a.customType({
      success: a.boolean().required(),
      deliveryId: a.string().required(),
      status: a.string().required(),
      message: a.string().required(),
    }),

    VolunteerStateResult: a.customType({
      success: a.boolean().required(),
      volunteerId: a.string().required(),
      availability: a.ref('VolunteerAvailability').required(),
      vehicleType: a.ref('VolunteerVehicle').required(),
      maxUnitsCapacity: a.integer().required(),
      message: a.string().required(),
    }),

    ReassignCoordinatorResult: a.customType({
      success: a.boolean().required(),
      shelterId: a.string().required(),
      previousCoordinatorUserId: a.string(),
      newCoordinatorUserId: a.string(),
      ownershipVersion: a.integer().required(),
      lockReleased: a.boolean().required(),
      requestsUpdated: a.integer().required(),
      allocationsUpdated: a.integer().required(),
      deliveriesUpdated: a.integer().required(),
      message: a.string().required(),
    }),

    DeliveryManifestOutput: a.customType({
      deliveryId: a.string().required(),
      trackingCode: a.string().required(),
      status: a.ref('DeliveryStatus').required(),
      category: a.string().required(),
      quantity: a.integer().required(),
      distanceKm: a.float().required(),
      scheduledWindow: a.string().required(),
      updatedAtLabel: a.string().required(),
      notes: a.string(),
      pickupCentreId: a.string().required(),
      pickupCentreName: a.string().required(),
      pickupCentreDistrict: a.string().required(),
      pickupCentreAddress: a.string().required(),
      destinationShelterId: a.string().required(),
      destinationShelterName: a.string().required(),
      destinationDistrict: a.string().required(),
      destinationAddress: a.string().required(),
    }),

    ShelterRequestMutationResult: a.customType({
      success: a.boolean().required(),
      requestId: a.string().required(),
      shelterId: a.string().required(),
      shelterCoordinatorUserId: a.string(),
      quantityRequested: a.integer().required(),
      urgency: a.ref('UrgencyLevel').required(),
      message: a.string().required(),
    }),

    CreateDonationResult: a.customType({
      success: a.boolean().required(),
      donationId: a.string().required(),
      centreId: a.string().required(),
      donorDisplayLabel: a.string().required(),
      quantityTotal: a.integer().required(),
      message: a.string().required(),
    }),

    OperationalDonationItem: a.customType({
      id: a.string().required(),
      donorDisplayLabel: a.string().required(),
      donorType: a.ref('DonorType').required(),
      category: a.string().required(),
      itemLabel: a.string().required(),
      quantityTotal: a.integer().required(),
      quantityAvailable: a.integer().required(),
      condition: a.ref('ItemCondition').required(),
      sizeSummary: a.string().required(),
      centreId: a.string().required(),
      loggedAt: a.string().required(),
      status: a.ref('DonationStatus'),
      unit: a.string(),
    }),

    DonationStatusMutationResult: a.customType({
      success: a.boolean().required(),
      donationId: a.string().required(),
      status: a.ref('DonationStatus').required(),
      message: a.string().required(),
    }),

    UserProfileOutput: a.customType({
      id: a.string().required(),
      email: a.string().required(),
      displayName: a.string().required(),
      role: a.string().required(),
      phoneMasked: a.string(),
      shelterId: a.string(),
      volunteerId: a.string(),
      centreId: a.string(),
      isActive: a.boolean().required(),
      createdAt: a.string(),
      updatedAt: a.string(),
    }),

    SupportTicketOutput: a.customType({
      id: a.string().required(),
      requesterUserId: a.string().required(),
      requesterName: a.string().required(),
      requesterEmail: a.string().required(),
      requesterRole: a.string().required(),
      category: a.ref('SupportCategory').required(),
      subject: a.string().required(),
      status: a.ref('SupportStatus').required(),
      assignedAdminUserId: a.string(),
      messageCount: a.integer().required(),
      lastMessageAt: a.string().required(),
      createdAt: a.string().required(),
      updatedAt: a.string().required(),
    }),

    SupportMessageOutput: a.customType({
      id: a.string().required(),
      ticketId: a.string().required(),
      senderUserId: a.string().required(),
      senderName: a.string().required(),
      senderRole: a.ref('SupportSenderRole').required(),
      body: a.string().required(),
      createdAt: a.string().required(),
    }),

    SupportTicketListOutput: a.customType({
      items: a.ref('SupportTicketOutput').required().array().required(),
      nextToken: a.string(),
    }),

    SupportConversationOutput: a.customType({
      ticket: a.ref('SupportTicketOutput').required(),
      messages: a.ref('SupportMessageOutput').required().array().required(),
    }),

    SupportReplyOutput: a.customType({
      ticket: a.ref('SupportTicketOutput').required(),
      message: a.ref('SupportMessageOutput').required(),
      emailStatus: a.ref('NotificationEmailStatus').required(),
    }),

    NotificationOutput: a.customType({
      id: a.string().required(),
      type: a.ref('NotificationType').required(),
      title: a.string().required(),
      message: a.string().required(),
      linkPath: a.string(),
      isRead: a.boolean().required(),
      readAt: a.string(),
      emailStatus: a.ref('NotificationEmailStatus').required(),
      createdAt: a.string().required(),
    }),

    NotificationListOutput: a.customType({
      items: a.ref('NotificationOutput').required().array().required(),
      unreadCount: a.integer().required(),
      nextToken: a.string(),
    }),

    MarkAllReadResult: a.customType({
      success: a.boolean().required(),
      updatedCount: a.integer().required(),
      unreadCount: a.integer().required(),
    }),

    OperationalDonationListResult: a.customType({
      items: a.ref('OperationalDonationItem').required().array().required(),
      nextToken: a.string(),
    }),

    ActivityFeedItem: a.customType({
      id: a.string().required(),
      type: a.ref('ActivityType').required(),
      title: a.string().required(),
      detail: a.string().required(),
      timestampLabel: a.string().required(),
      createdAt: a.string(),
    }),

    ActivityFeedListResult: a.customType({
      items: a.ref('ActivityFeedItem').required().array().required(),
      nextToken: a.string(),
    }),

    RoleApplicationOutput: a.customType({
      id: a.string().required(),
      applicationType: a.ref('RoleApplicationType').required(),
      status: a.ref('RoleApplicationStatus').required(),
      applicantName: a.string().required(),
      applicantEmail: a.string().required(),
      phone: a.string().required(),
      address: a.string().required(),
      city: a.string().required(),
      district: a.string().required(),
      availability: a.string(),
      preferredActivities: a.string(),
      skillsAndExperience: a.string(),
      emergencyContact: a.string(),
      shelterName: a.string(),
      organizationType: a.string(),
      shelterCapacity: a.integer(),
      residentsSupported: a.integer(),
      contactPerson: a.string(),
      registrationReference: a.string(),
      additionalInformation: a.string(),
      adminRemarks: a.string(),
      rejectionReason: a.string(),
      reviewHistoryJson: a.string().required(),
      createdAt: a.datetime().required(),
      updatedAt: a.datetime().required(),
      createdAtLabel: a.string().required(),
      reviewedAt: a.datetime(),
    }),

    RoleApplicationListOutput: a.customType({
      items: a.ref('RoleApplicationOutput').required().array().required(),
      nextToken: a.string(),
    }),

    generateAllocationRecommendations: a
      .query()
      .arguments({
        shelterId: a.string(),
      })
      .returns(a.ref('AllocationRecommendationOutput').array())
      .authorization((allow) => [
        allow.groups(['Admins', 'ShelterCoordinators']),
      ])
      .handler(a.handler.function(allocationEngine)),

    stageAllocation: a
      .mutation()
      .arguments({
        requestId: a.string().required(),
        donationId: a.string().required(),
        units: a.integer(),
      })
      .returns(a.ref('StageAllocationResult'))
      .authorization((allow) => [allow.group('Admins')])
      .handler(a.handler.function(allocationEngine)),

    assignVolunteerToDelivery: a
      .mutation()
      .arguments({
        deliveryId: a.string().required(),
        volunteerId: a.string().required(),
      })
      .returns(a.ref('DispatchResult'))
      .authorization((allow) => [allow.groups(['Admins', 'Volunteers'])])
      .handler(a.handler.function(dispatchDelivery)),

    completeDelivery: a
      .mutation()
      .arguments({
        deliveryId: a.string().required(),
      })
      .returns(a.ref('DispatchResult'))
      .authorization((allow) => [allow.groups(['Admins', 'Volunteers'])])
      .handler(a.handler.function(dispatchDelivery)),

    unassignDeliveryVolunteer: a
      .mutation()
      .arguments({
        deliveryId: a.string().required(),
        reason: a.string(),
      })
      .returns(a.ref('DispatchResult'))
      .authorization((allow) => [allow.group('Admins')])
      .handler(a.handler.function(dispatchDelivery)),

    setVolunteerAvailability: a
      .mutation()
      .arguments({
        volunteerId: a.string().required(),
        availability: a.ref('VolunteerAvailability').required(),
        vehicleType: a.ref('VolunteerVehicle'),
        maxUnitsCapacity: a.integer(),
      })
      .returns(a.ref('VolunteerStateResult'))
      .authorization((allow) => [allow.groups(['Admins', 'Volunteers'])])
      .handler(a.handler.function(dispatchDelivery)),

    getMyAssignedDeliveryManifest: a
      .query()
      .arguments({
        deliveryId: a.string().required(),
      })
      .returns(a.ref('DeliveryManifestOutput'))
      .authorization((allow) => [allow.group('Volunteers')])
      .handler(a.handler.function(dispatchDelivery)),

    reassignShelterCoordinator: a
      .mutation()
      .arguments({
        shelterId: a.string().required(),
        newCoordinatorUserId: a.string(),
        forceTakeover: a.boolean(),
      })
      .returns(a.ref('ReassignCoordinatorResult'))
      .authorization((allow) => [allow.group('Admins')])
      .handler(a.handler.function(shelterOperations)),

    submitShelterRequest: a
      .mutation()
      .arguments({
        shelterId: a.string().required(),
        category: a.string().required(),
        quantityRequested: a.integer().required(),
        urgency: a.ref('UrgencyLevel').required(),
        neededBy: a.string().required(),
        notes: a.string().required(),
      })
      .returns(a.ref('ShelterRequestMutationResult'))
      .authorization((allow) => [
        allow.groups(['Admins', 'ShelterCoordinators']),
      ])
      .handler(a.handler.function(shelterOperations)),

    editShelterRequest: a
      .mutation()
      .arguments({
        requestId: a.string().required(),
        category: a.string(),
        quantityRequested: a.integer(),
        urgency: a.ref('UrgencyLevel'),
        neededBy: a.string(),
        notes: a.string(),
      })
      .returns(a.ref('ShelterRequestMutationResult'))
      .authorization((allow) => [
        allow.groups(['Admins', 'ShelterCoordinators']),
      ])
      .handler(a.handler.function(shelterOperations)),

    registerDonation: a
      .mutation()
      .arguments({
        donorName: a.string().required(),
        donorType: a.ref('DonorType').required(),
        category: a.string().required(),
        itemLabel: a.string().required(),
        quantityTotal: a.integer().required(),
        condition: a.ref('ItemCondition').required(),
        sizeSummary: a.string().required(),
        centreId: a.string().required(),
        notes: a.string(),
        donorUserId: a.string(),
        unit: a.string(),
        dropoffDetails: a.string(),
      })
      .returns(a.ref('CreateDonationResult'))
      .authorization((allow) => [allow.groups(['Admins', 'Donors'])])
      .handler(a.handler.function(donationOperations)),

    cancelMyDonation: a
      .mutation()
      .arguments({
        donationId: a.string().required(),
        reason: a.string(),
      })
      .returns(a.ref('DonationStatusMutationResult'))
      .authorization((allow) => [allow.groups(['Admins', 'Donors'])])
      .handler(a.handler.function(donationOperations)),

    adminUpdateDonationStatus: a
      .mutation()
      .arguments({
        donationId: a.string().required(),
        status: a.ref('DonationStatus').required(),
        notes: a.string(),
      })
      .returns(a.ref('DonationStatusMutationResult'))
      .authorization((allow) => [allow.group('Admins')])
      .handler(a.handler.function(donationOperations)),

    listOperationalDonations: a
      .query()
      .arguments({
        centreId: a.string(),
        category: a.string(),
        onlyAvailable: a.boolean(),
        limit: a.integer(),
        nextToken: a.string(),
      })
      .returns(a.ref('OperationalDonationListResult'))
      .authorization((allow) => [
        allow.groups(['Admins', 'ShelterCoordinators']),
      ])
      .handler(a.handler.function(donationOperations)),

    listActivityFeed: a
      .query()
      .arguments({
        type: a.ref('ActivityType'),
        limit: a.integer(),
        nextToken: a.string(),
      })
      .returns(a.ref('ActivityFeedListResult'))
      .authorization((allow) => [
        allow.groups(['Admins', 'Donors', 'ShelterCoordinators', 'Volunteers']),
      ])
      .handler(a.handler.function(activityFeed)),

    submitRoleApplication: a
      .mutation()
      .arguments({
        applicationType: a.ref('RoleApplicationType').required(),
        applicantName: a.string().required(),
        phone: a.string().required(),
        address: a.string().required(),
        city: a.string().required(),
        district: a.string().required(),
        availability: a.string(),
        preferredActivities: a.string(),
        skillsAndExperience: a.string(),
        emergencyContact: a.string(),
        shelterName: a.string(),
        organizationType: a.string(),
        shelterCapacity: a.integer(),
        residentsSupported: a.integer(),
        contactPerson: a.string(),
        registrationReference: a.string(),
        additionalInformation: a.string(),
      })
      .returns(a.ref('RoleApplicationOutput'))
      .authorization((allow) => [allow.group('Donors')])
      .handler(a.handler.function(roleApplications)),

    listMyRoleApplications: a
      .query()
      .arguments({ limit: a.integer(), nextToken: a.string() })
      .returns(a.ref('RoleApplicationListOutput'))
      .authorization((allow) => [allow.groups(['Donors', 'Volunteers', 'ShelterCoordinators', 'Admins'])])
      .handler(a.handler.function(roleApplications)),

    adminListRoleApplications: a
      .query()
      .arguments({
        applicationType: a.ref('RoleApplicationType'),
        status: a.ref('RoleApplicationStatus'),
        limit: a.integer(),
        nextToken: a.string(),
      })
      .returns(a.ref('RoleApplicationListOutput'))
      .authorization((allow) => [allow.group('Admins')])
      .handler(a.handler.function(roleApplications)),

    reviewRoleApplication: a
      .mutation()
      .arguments({
        applicationId: a.string().required(),
        decision: a.ref('RoleApplicationReviewAction').required(),
        remarks: a.string(),
        rejectionReason: a.string(),
      })
      .returns(a.ref('RoleApplicationOutput'))
      .authorization((allow) => [allow.group('Admins')])
      .handler(a.handler.function(roleApplications)),

    getMyProfile: a
      .query()
      .returns(a.ref('UserProfileOutput'))
      .authorization((allow) => [
        allow.groups(['Admins', 'Donors', 'ShelterCoordinators', 'Volunteers']),
      ])
      .handler(a.handler.function(userOperations)),

    updateMyProfile: a
      .mutation()
      .arguments({
        displayName: a.string().required(),
        phoneMasked: a.string(),
      })
      .returns(a.ref('UserProfileOutput'))
      .authorization((allow) => [
        allow.groups(['Admins', 'Donors', 'ShelterCoordinators', 'Volunteers']),
      ])
      .handler(a.handler.function(userOperations)),

    syncMyVerifiedEmail: a
      .mutation()
      .returns(a.ref('UserProfileOutput'))
      .authorization((allow) => [
        allow.groups(['Admins', 'Donors', 'ShelterCoordinators', 'Volunteers']),
      ])
      .handler(a.handler.function(userOperations)),

    adminListUsers: a
      .query()
      .arguments({ role: a.string() })
      .returns(a.ref('UserProfileOutput').required().array().required())
      .authorization((allow) => [allow.group('Admins')])
      .handler(a.handler.function(userOperations)),

    adminSetUserActiveStatus: a
      .mutation()
      .arguments({
        userId: a.string().required(),
        isActive: a.boolean().required(),
      })
      .returns(a.ref('UserProfileOutput'))
      .authorization((allow) => [allow.group('Admins')])
      .handler(a.handler.function(userOperations)),

    createSupportRequest: a
      .mutation()
      .arguments({
        category: a.ref('SupportCategory').required(),
        subject: a.string().required(),
        message: a.string().required(),
        clientRequestId: a.string(),
      })
      .returns(a.ref('SupportReplyOutput'))
      .authorization((allow) => [
        allow.groups(['Admins', 'Donors', 'ShelterCoordinators', 'Volunteers']),
      ])
      .handler(a.handler.function(supportOperations)),

    listMySupportRequests: a
      .query()
      .arguments({
        status: a.ref('SupportStatus'),
        category: a.ref('SupportCategory'),
        limit: a.integer(),
        nextToken: a.string(),
      })
      .returns(a.ref('SupportTicketListOutput'))
      .authorization((allow) => [
        allow.groups(['Admins', 'Donors', 'ShelterCoordinators', 'Volunteers']),
      ])
      .handler(a.handler.function(supportOperations)),

    adminListSupportRequests: a
      .query()
      .arguments({
        status: a.ref('SupportStatus'),
        category: a.ref('SupportCategory'),
        limit: a.integer(),
        nextToken: a.string(),
      })
      .returns(a.ref('SupportTicketListOutput'))
      .authorization((allow) => [allow.group('Admins')])
      .handler(a.handler.function(supportOperations)),

    getSupportConversation: a
      .query()
      .arguments({ ticketId: a.string().required() })
      .returns(a.ref('SupportConversationOutput'))
      .authorization((allow) => [
        allow.groups(['Admins', 'Donors', 'ShelterCoordinators', 'Volunteers']),
      ])
      .handler(a.handler.function(supportOperations)),

    replySupportRequest: a
      .mutation()
      .arguments({
        ticketId: a.string().required(),
        message: a.string().required(),
        clientMessageId: a.string(),
      })
      .returns(a.ref('SupportReplyOutput'))
      .authorization((allow) => [
        allow.groups(['Admins', 'Donors', 'ShelterCoordinators', 'Volunteers']),
      ])
      .handler(a.handler.function(supportOperations)),

    adminUpdateSupportStatus: a
      .mutation()
      .arguments({
        ticketId: a.string().required(),
        status: a.ref('SupportStatus').required(),
        assignedAdminUserId: a.string(),
      })
      .returns(a.ref('SupportTicketOutput'))
      .authorization((allow) => [allow.group('Admins')])
      .handler(a.handler.function(supportOperations)),

    listMyNotifications: a
      .query()
      .arguments({ limit: a.integer(), nextToken: a.string() })
      .returns(a.ref('NotificationListOutput'))
      .authorization((allow) => [
        allow.groups(['Admins', 'Donors', 'ShelterCoordinators', 'Volunteers']),
      ])
      .handler(a.handler.function(notificationOperations)),

    markNotificationRead: a
      .mutation()
      .arguments({ notificationId: a.string().required() })
      .returns(a.ref('NotificationOutput'))
      .authorization((allow) => [
        allow.groups(['Admins', 'Donors', 'ShelterCoordinators', 'Volunteers']),
      ])
      .handler(a.handler.function(notificationOperations)),

    markAllNotificationsRead: a
      .mutation()
      .returns(a.ref('MarkAllReadResult'))
      .authorization((allow) => [
        allow.groups(['Admins', 'Donors', 'ShelterCoordinators', 'Volunteers']),
      ])
      .handler(a.handler.function(notificationOperations)),

    adminCreateAnnouncement: a
      .mutation()
      .arguments({
        recipientUserId: a.string().required(),
        title: a.string().required(),
        message: a.string().required(),
        linkPath: a.string(),
      })
      .returns(a.ref('NotificationOutput'))
      .authorization((allow) => [allow.group('Admins')])
      .handler(a.handler.function(notificationOperations)),
  })

export type Schema = ClientSchema<typeof schema>

export const data = defineData({
  schema,
  authorizationModes: {
    defaultAuthorizationMode: 'userPool',
  },
})
