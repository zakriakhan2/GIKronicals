export const ROLES = ["STUDENT", "SOCIETY"] as const;
export type Role = (typeof ROLES)[number];

export const EXPENSE_CATEGORIES = ["MESS", "CAMPUS_CAFE", "CAMPUS_RESTAURANT", "TRIP_OUTING"] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];
export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  MESS: "Mess",
  CAMPUS_CAFE: "Campus Cafe",
  CAMPUS_RESTAURANT: "Campus Restaurants",
  TRIP_OUTING: "Trips & Outings",
};
export const EXPENSE_CATEGORY_COLORS: Record<ExpenseCategory, string> = {
  MESS: "#FF6B00",
  CAMPUS_CAFE: "#FFB347",
  CAMPUS_RESTAURANT: "#7C9CFF",
  TRIP_OUTING: "#4FD1C5",
};

export const SOCIETY_CATEGORIES = ["ENGINEERING", "COMPUTING_SCIENCE", "ARTS_MEDIA_COMMUNITY"] as const;
export type SocietyCategory = (typeof SOCIETY_CATEGORIES)[number];
export const SOCIETY_CATEGORY_LABELS: Record<SocietyCategory, string> = {
  ENGINEERING: "Engineering & professional chapter",
  COMPUTING_SCIENCE: "Computing, science & mathematics",
  ARTS_MEDIA_COMMUNITY: "Arts, media, leadership & community",
};

export const EVENT_CATEGORIES = [
  "TECHNICAL", "WORKSHOP", "COMPETITION", "CONFERENCE", "CULTURAL", "ACADEMIC", "SOCIAL", "SPORTS",
] as const;
export type EventCategory = (typeof EVENT_CATEGORIES)[number];
export const EVENT_CATEGORY_LABELS: Record<EventCategory, string> = {
  TECHNICAL: "Technical",
  WORKSHOP: "Workshop",
  COMPETITION: "Competition",
  CONFERENCE: "Conference",
  CULTURAL: "Cultural",
  ACADEMIC: "Academic",
  SOCIAL: "Social & welfare",
  SPORTS: "Sports",
};

export const PLACE_KINDS = ["DINE", "TRIP"] as const;
export type PlaceKind = (typeof PLACE_KINDS)[number];

export type PastEdition = { year: number; when: string; summary: string };
