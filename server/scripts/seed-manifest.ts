export interface ManifestIdentity {
  readonly lagId: string
  readonly firstName: string
  readonly lastName: string
  readonly verified: boolean
}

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

export const CASE_FREE_IDS: readonly ManifestIdentity[] = [
  { lagId: 'LAG100004', firstName: 'Tunde', lastName: 'Adebayo', verified: true },
  { lagId: 'LAG100024', firstName: 'Hassan', lastName: 'Danladi', verified: true },
]

export const NONEXISTENT_IDS: readonly string[] = ['LAG100010', 'LAG100020']
