// The time of day on the visitor's own clock, which sets the light on the
// page.

export type TimeOfDay = 'morning' | 'midday' | 'night'

/** Morning from 5 to 11, midday from 11 to 17, night the rest. */
export function timeOfDay(hour: number): TimeOfDay {
  if (hour >= 5 && hour < 11) return 'morning'
  if (hour >= 11 && hour < 17) return 'midday'
  return 'night'
}
