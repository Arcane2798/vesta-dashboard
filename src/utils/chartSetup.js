// chartSetup.js
// Registers the Chart.js parts we use and sets a calm default style for every chart.
import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Filler,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
} from 'chart.js'

ChartJS.register(ArcElement, BarElement, CategoryScale, Filler, LinearScale, LineElement, PointElement, Tooltip)

ChartJS.defaults.font.family = "'Inter', system-ui, sans-serif"
ChartJS.defaults.font.size = 11
ChartJS.defaults.color = '#8a8580'
ChartJS.defaults.borderColor = '#efede8'
ChartJS.defaults.plugins.tooltip.backgroundColor = '#16181d'
ChartJS.defaults.plugins.tooltip.padding = 10
ChartJS.defaults.plugins.tooltip.cornerRadius = 8

// The colour of each violation type, used everywhere
export const TYPE_COLORS = { 'no helmet': '#f2551d', 'no vest': '#1f2a5c' }
