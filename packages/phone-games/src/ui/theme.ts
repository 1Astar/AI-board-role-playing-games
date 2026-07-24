export const theme = {
  felt: '#1f4a38',
  feltDeep: '#163528',
  cream: '#f4efe6',
  ink: '#1a1814',
  inkMuted: '#6b655c',
  tile: {
    red: '#c62828',
    blue: '#1565c0',
    yellow: '#e6a817',
    black: '#212121',
  },
  fontDisplay: '"Bricolage Grotesque", "Segoe UI", sans-serif',
  fontBody: '"Manrope", "Segoe UI", sans-serif',
} as const

let fontsLoaded = false

/** Idempotent font inject so embedded hosts also get the look. */
export function ensureGameFonts() {
  if (fontsLoaded || typeof document === 'undefined') return
  fontsLoaded = true
  const id = 'phone-games-fonts'
  if (document.getElementById(id)) return
  const link = document.createElement('link')
  link.id = id
  link.rel = 'stylesheet'
  link.href =
    'https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;700&family=Manrope:wght@500;600;700&display=swap'
  document.head.appendChild(link)
}
