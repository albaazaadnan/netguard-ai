// Reproduced from the saved binary checkpoint. See NetGuard/validation/evidence.json.
// These counts describe the original binary run only. Never use them for joint rankings.
export const reported = {
  dataset: 'Improved CIC-IDS2017',
  known: { total: 284675, attacks: 56967, misses: 16, falseAlerts: 4 },
  withheld: { attacks: 887, detected: 0, labels: 6 }
}
const { total, misses, falseAlerts } = reported.known
export const accuracy = (100 * (total - misses - falseAlerts) / total).toFixed(2) + '%'
export const count = (n: number) => n.toLocaleString('en-US')
