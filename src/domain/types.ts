export type Role = "Front Desk Staff" | "Housekeeping Staff" | "Supervisor / Hotel Manager";
export type ActorRole = Role | "Guest";
export interface Actor { name: string; role: ActorRole }

export type PreferenceKey = "low-fragrance" | "feather-free" | "ventilation" | "quiet" | "sensitive-skin";
export type HousekeepingStatus = "Clean" | "Cleaning In Progress" | "Needs Cleaning" | "Out of Service";
export type BeddingType = "Feather" | "Feather-free";
export type AmenityType = "Standard" | "Sensitive-skin";
export type ComplaintCategory = "fragrance" | "bedding" | "ventilation" | "noise" | "amenities";

export interface Complaint {
  id: string;
  category: ComplaintCategory;
  description: string;
  reportedAt: string;
  bookingRef: string;
  outcomeId: string | null;
  resolvedAt: string | null;
  resolvedBy: string | null;
  resolutionNote: string | null;
}

export interface HistoryEntry { at: string; activity: string; by: string }

export interface Room {
  number: string;
  type: string;
  housekeepingStatus: HousekeepingStatus;
  cleaningProduct: string;
  lastCleanedAt: string;
  fragranceApplied: boolean;
  lastFragranceAt: string | null;
  odourCheckedAt: string | null;
  ventilationMinutes: number;
  ventilatedAt: string | null;
  beddingType: BeddingType;
  amenityType: AmenityType;
  quietRoom: boolean;
  signOff: { by: string; at: string } | null;
  complaints: Complaint[];
  history: HistoryEntry[];
}

export interface Booking {
  ref: string;
  guestName: string;
  checkIn: string;
  checkOut: string;
  roomNumber: string | null;
  status: "Upcoming" | "Completed";
}

export interface GuestProfile {
  id: string;
  bookingRef: string;
  guestName: string;
  checkIn: string;
  checkOut: string;
  preferences: PreferenceKey[];
  submittedAt: string;
}

export type TaskType = "standard-clean" | "neutral-prep" | "bedding" | "amenities" | "ventilation" | "odour-check";

export interface TaskTemplate {
  type: TaskType;
  title: string;
  reasons: string[];
  /** Preferences this task serves. Empty for the standard housekeeping clean. */
  preferences: PreferenceKey[];
  requiredMinutes?: number;
}

export interface ProtocolTask extends TaskTemplate {
  id: string;
  completedAt: string | null;
  completedBy: string | null;
  recorded: string | null;
}

export type ProtocolStatus = "Pending" | "In Progress" | "Awaiting Verification" | "Verified";

export interface Protocol {
  id: string;
  bookingRef: string;
  roomNumber: string;
  tasks: ProtocolTask[];
  generatedAt: string;
  generatedBy: string;
  submittedAt: string | null;
  submittedBy: string | null;
  verifiedAt: string | null;
  verifiedBy: string | null;
  /** Set when the guest is moved to another room before the work is verified. */
  cancelledAt: string | null;
}

export type ReleaseStatus = "Approved" | "Blocked" | "Escalated" | "Reassigned";

export interface ReleaseRecord {
  id: string;
  bookingRef: string;
  roomNumber: string;
  status: ReleaseStatus;
  reasons: string[];
  decidedAt: string;
  decidedBy: string;
  protocolId: string | null;
  preferences: PreferenceKey[];
  /** A supervisor deliberately withheld release. */
  manual: boolean;
  /** An earlier approval stopped being valid because something relevant changed. */
  materialChange: boolean;
}

export interface PassportActivity { type: TaskType; title: string; completedAt: string; recorded: string | null }
export interface PassportConfirmation { preference: PreferenceKey; text: string; basis: "Prepared for this stay" | "Already in place" }

export interface Passport {
  id: string;
  bookingRef: string;
  roomNumber: string;
  hotelName: string;
  guestName: string;
  releaseId: string;
  protocolId: string | null;
  preparedAt: string;
  generatedAt: string;
  activities: PassportActivity[];
  confirmations: PassportConfirmation[];
  supervisorName: string;
  releasedAt: string;
}

export interface Outcome {
  id: string;
  bookingRef: string;
  roomNumber: string;
  profileId: string;
  protocolId: string | null;
  releaseId: string;
  rating: number;
  preferencesMet: boolean;
  unmetPreferences: PreferenceKey[];
  fragranceComplaint: boolean;
  roomChangeRequested: boolean;
  repeatBooking: boolean;
  comments: string;
  submittedAt: string;
}

export interface AppState {
  rooms: Room[];
  bookings: Booking[];
  profiles: GuestProfile[];
  protocols: Protocol[];
  releases: ReleaseRecord[];
  passports: Passport[];
  outcomes: Outcome[];
}
