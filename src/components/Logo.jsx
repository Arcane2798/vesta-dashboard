// Logo.jsx
// The VESTA "V" mark: an orange V on a white circle (same as public/favicon.svg).
export const LOGO_PATH =
  'M15 31 L50 89 L85 31 A11.5 11.5 0 1 0 62.5 27 C62.5 33 67 38 66 44 C64.5 52 54 54 50 46 L37 21 A12 12 0 0 0 15 31 Z'

export default function Logo({ size = 36 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label="VESTA">
      <circle cx="50" cy="50" r="50" fill="#fff" />
      {/* shrink the V a little so it sits inside the circle with some margin */}
      <path transform="translate(50 52) scale(0.8) translate(-50 -52)" d={LOGO_PATH} fill="#f2551d" />
    </svg>
  )
}
