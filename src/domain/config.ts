import type { AmenityType, BeddingType, ComplaintCategory, HousekeepingStatus, PreferenceKey, Role, TaskType } from "./types";

export const HOTEL_NAME = "The Larkmere, Bath";

export const ROLES: Role[] = ["Front Desk Staff", "Housekeeping Staff", "Supervisor / Hotel Manager"];

/**
 * Demonstration protocol values.
 *
 * The two-hour fragrance window comes from the business plan. The ventilation
 * durations are placeholders for the demonstration: they are not medically
 * validated. The founder supplies and approves the final values; change them here.
 */
export const PROTOCOL_RULES = {
  fragranceWindowMinutes: 120,
  fragranceVentilationMinutes: 30,
  additionalVentilationMinutes: 60,
};

export const PREFERENCES: Record<PreferenceKey, { label: string; description: string }> = {
  "low-fragrance": { label: "Low-fragrance room", description: "Prepared without scented products shortly before you arrive." },
  "feather-free": { label: "Feather-free bedding", description: "Pillows and duvet with no feather or down filling." },
  ventilation: { label: "Additional ventilation", description: "The room is aired for longer before you arrive." },
  quiet: { label: "Quiet room", description: "Away from lifts, service areas and street noise." },
  "sensitive-skin": { label: "Sensitive-skin amenities", description: "Gentle, unperfumed toiletries in place of our standard range." },
};
export const PREFERENCE_KEYS = Object.keys(PREFERENCES) as PreferenceKey[];

export const COMPLAINT_CATEGORIES: Record<ComplaintCategory, { label: string; relevantTo: PreferenceKey[] }> = {
  fragrance: { label: "Fragrance or odour", relevantTo: ["low-fragrance", "ventilation"] },
  bedding: { label: "Bedding", relevantTo: ["feather-free"] },
  ventilation: { label: "Ventilation", relevantTo: ["ventilation"] },
  noise: { label: "Noise", relevantTo: ["quiet"] },
  amenities: { label: "Amenities", relevantTo: ["sensitive-skin"] },
};

/** Which complaint is recorded when a guest says a preference was not met. */
export const PREFERENCE_COMPLAINT: Record<PreferenceKey, ComplaintCategory> = {
  "low-fragrance": "fragrance",
  "feather-free": "bedding",
  ventilation: "ventilation",
  quiet: "noise",
  "sensitive-skin": "amenities",
};

export const CLEANING_PRODUCTS: { name: string; scented: boolean }[] = [
  { name: "Neutral pH cleaner (unscented)", scented: false },
  { name: "Unscented surface wipes", scented: false },
  { name: "Citrus multi-surface cleaner (scented)", scented: true },
  { name: "Lavender room spray and polish (scented)", scented: true },
];
export const NEUTRAL_PRODUCT = CLEANING_PRODUCTS[0].name;
export const isScented = (product: string) => CLEANING_PRODUCTS.some((p) => p.name === product && p.scented);

export const HOUSEKEEPING_STATUSES: HousekeepingStatus[] = ["Clean", "Cleaning In Progress", "Needs Cleaning", "Out of Service"];
export const BEDDING_TYPES: BeddingType[] = ["Feather", "Feather-free"];
export const AMENITY_TYPES: AmenityType[] = ["Standard", "Sensitive-skin"];

/** The order tasks are listed in, and the tasks that must be finished before each one. */
export const TASK_ORDER: TaskType[] = ["standard-clean", "neutral-prep", "bedding", "amenities", "ventilation", "odour-check"];
export const TASK_PREREQUISITES: Record<TaskType, TaskType[]> = {
  "standard-clean": [],
  "neutral-prep": [],
  bedding: [],
  amenities: [],
  ventilation: ["standard-clean", "neutral-prep"],
  "odour-check": ["standard-clean", "neutral-prep", "ventilation"],
};

export const PASSPORT_DISCLAIMER =
  "This passport confirms the documented room preparation activities. It does not constitute medical certification or guarantee an allergen-free environment.";
