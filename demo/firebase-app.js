// DEMO MODE ONLY (npm run demo). Stands in for 'firebase/app' so the dashboard
// can be previewed without a Firebase project. Not used by `npm run dev` or `npm run build`.
export function initializeApp(config) {
  return { demo: true, config }
}
