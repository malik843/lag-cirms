export interface ManifestIdentity {
  readonly lagId: string
  readonly firstName: string
  readonly lastName: string
  readonly verified: boolean
}

/**
 * Identities with at least one synthetic case linked in `seed.ts`.
 * The client derives the person status from the linked case count, so every
 * entry here is presented as a "Suspect".
 */
export const SEED_MANIFEST: readonly ManifestIdentity[] = [
  { lagId: 'LAG100001', firstName: 'Adeola', lastName: 'Johnson', verified: true },
  { lagId: 'LAG100002', firstName: 'Chinedu', lastName: 'Okafor', verified: true },
  { lagId: 'LAG100003', firstName: 'Fatima', lastName: 'Bello', verified: true },
  { lagId: 'LAG100005', firstName: 'Ngozi', lastName: 'Okeke', verified: false },
  { lagId: 'LAG100015', firstName: 'Funke', lastName: 'Alabi', verified: false },
  { lagId: 'LAG100021', firstName: 'Kemi', lastName: 'Ajayi', verified: true },
  { lagId: 'LAG100022', firstName: 'Umar', lastName: 'Garba', verified: true },
  { lagId: 'LAG100023', firstName: 'Tope', lastName: 'Akinola', verified: true },
  { lagId: 'LAG100025', firstName: 'Nneka', lastName: 'Onyeka', verified: false },
  { lagId: 'LAG100027', firstName: 'Maryam', lastName: 'Yusuf', verified: true },
]

/**
 * Identities with no linked case records. The client presents every entry here
 * as a "Civilian" and opens the dedicated no-recorded-case page. Profiles stay
 * live in the LagID Sandbox API; no PII is written to MongoDB for these IDs.
 */
export const CIVILIAN_IDS: readonly ManifestIdentity[] = [
  { lagId: 'LAG100004', firstName: 'Tunde', lastName: 'Adebayo', verified: true },
  { lagId: 'LAG100006', firstName: 'Ibrahim', lastName: 'Musa', verified: true },
  { lagId: 'LAG100007', firstName: 'Aisha', lastName: 'Abdullahi', verified: true },
  { lagId: 'LAG100008', firstName: 'Emeka', lastName: 'Nwosu', verified: true },
  { lagId: 'LAG100009', firstName: 'Bukola', lastName: 'Adeyemi', verified: true },
  { lagId: 'LAG100011', firstName: 'Chioma', lastName: 'Eze', verified: true },
  { lagId: 'LAG100012', firstName: 'Kunle', lastName: 'Balogun', verified: true },
  { lagId: 'LAG100013', firstName: 'Halima', lastName: 'Suleiman', verified: true },
  { lagId: 'LAG100014', firstName: 'Obinna', lastName: 'Okonkwo', verified: true },
  { lagId: 'LAG100024', firstName: 'Hassan', lastName: 'Danladi', verified: true },
]

export const NONEXISTENT_IDS: readonly string[] = ['LAG100010', 'LAG100020']
