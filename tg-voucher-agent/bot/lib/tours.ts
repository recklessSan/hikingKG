// The public Google Doc template only shows a sample "Tour Program: Hong Islands"
// (not a menu of names). Hong Islands is first; the rest are usual Marlin Krabi
// day trips staff pick from buttons.
// https://docs.google.com/document/d/1t3yadVEKut9uLg2qA0peua0D94dz6nDopzGOY74VQCs/export?format=txt

export const TOUR_PROGRAMS = [
  "Hong Islands",
  "4 Islands",
  "Phi Phi Islands",
  "James Bond Island",
  "Railay / Phra Nang",
  "Hot Springs + Emerald Pool",
  "Krabi City Tour",
  "Sunset Dinner Cruise",
  "Kayaking",
] as const;

export type TourProgram = (typeof TOUR_PROGRAMS)[number];

export function tourByIndex(index: number): string | null {
  if (!Number.isInteger(index) || index < 0 || index >= TOUR_PROGRAMS.length) return null;
  return TOUR_PROGRAMS[index] ?? null;
}
