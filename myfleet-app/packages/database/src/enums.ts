// Domain enum re-exports.
//
// Phase 1 shipped only `Role` (auth slice). Phase 2 adds the rest of the
// domain enums alongside the Carrier/Vehicle/Claim/Delegation/Trailer models.
// 

export {
  CarrierAttachmentCategory,
  CarrierRegistryKind, // CEIDG / KRS / foreign company-registry document kind
  ClaimStatus,
  DelegationCancelReason, // Manual / auto_stale (Delegation.cancelReason)
  DelegationStatus,
  DocumentExpiryStage, // Expiry-cron dedup stage on attachment files
  DocumentStatus, // Verification state of an attachment file
  DriverAttachmentCategory,
  DriverLanguage,
  DriverNationality,
  EuroNorm,
  PlannerAssignmentSource, // Planista history row origin
  PlannerTransferStatus, // Vehicle planner transfer request lifecycle
  Role,
  TrailerAttachmentCategory,
  VehicleAttachmentCategory,
  VehicleDayState,
  VehicleStatusSource,
  VehicleType,
  WasteCountry,
} from './generated';
