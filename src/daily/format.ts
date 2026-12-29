export function formatMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return rest ? `${hours} h ${rest} min` : `${hours} h`
}

export function formatDay(key: string, style: 'long' | 'short'): string {
  return new Date(`${key}T12:00:00`).toLocaleDateString('en-US', {
    weekday: style,
    month: style,
    day: 'numeric',
  })
}
