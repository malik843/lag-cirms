import mongoose from 'mongoose'
import { env } from '../src/config/env.js'
import { normalizeLagId } from '../src/lib/lagId.js'
import { batchLookup } from '../src/lib/lagIdClient.js'
import { Case, type CaseStatus } from '../src/models/Case.js'
import type { Division } from '../src/models/User.js'
import {
  CIVILIAN_IDS,
  NONEXISTENT_IDS,
  SEED_MANIFEST,
} from './seed-manifest.js'

interface TimelineSeed {
  date: Date
  event: string
  status: CaseStatus
  division: Division
}

interface CaseTemplate {
  lagId: string
  caseRef: string
  originDivision: Division
  allegedOffence: string
  status: CaseStatus
  summary: string
  timeline: TimelineSeed[]
}

const CASE_TEMPLATES: readonly CaseTemplate[] = [
  // LAG100001 Adeola Johnson (verified): 3 cases across all 3 divisions
  {
    lagId: 'LAG100001',
    caseRef: 'SYN-IKJ-2026-0001',
    originDivision: 'Ikeja Division',
    allegedOffence: 'Alleged theft',
    status: 'under_investigation',
    summary:
      'Complainant reported missing inventory items from a retail store in Ikeja; subject recorded for routine inquiry. (Synthetic demo record)',
    timeline: [
      {
        date: new Date('2026-02-10T09:30:00.000Z'),
        event: 'Incident report filed at Ikeja Division desk.',
        status: 'incident_reported',
        division: 'Ikeja Division',
      },
      {
        date: new Date('2026-02-18T14:15:00.000Z'),
        event: 'Subject listed as person of interest following witness statement.',
        status: 'person_of_interest',
        division: 'Ikeja Division',
      },
      {
        date: new Date('2026-03-04T11:00:00.000Z'),
        event: 'Case assigned to investigating officer for document review.',
        status: 'under_investigation',
        division: 'Ikeja Division',
      },
    ],
  },
  {
    lagId: 'LAG100001',
    caseRef: 'SYN-YAB-2026-0002',
    originDivision: 'Yaba Division',
    allegedOffence: 'Alleged fraud',
    status: 'charged_before_court',
    summary:
      'Disputed electronic transfer reported by vendor in Yaba; case file referred to magistrate court for hearing. (Synthetic demo record)',
    timeline: [
      {
        date: new Date('2026-03-22T10:00:00.000Z'),
        event: 'Written complaint logged regarding disputed payment receipt.',
        status: 'incident_reported',
        division: 'Yaba Division',
      },
      {
        date: new Date('2026-04-05T13:45:00.000Z'),
        event: 'Subject invited and interviewed under caution at Yaba Division.',
        status: 'under_investigation',
        division: 'Yaba Division',
      },
      {
        date: new Date('2026-05-12T08:30:00.000Z'),
        event: 'Subject taken into custody pending charge filing.',
        status: 'arrested',
        division: 'Yaba Division',
      },
      {
        date: new Date('2026-05-19T09:00:00.000Z'),
        event: 'Formal charge sheet filed before magistrate court.',
        status: 'charged_before_court',
        division: 'Yaba Division',
      },
    ],
  },
  {
    lagId: 'LAG100001',
    caseRef: 'SYN-LEK-2026-0003',
    originDivision: 'Lekki Division',
    allegedOffence: 'Alleged trespass',
    status: 'person_of_interest',
    summary:
      'Estate security reported unauthorized entry attempt at a residential gate in Lekki; identity logged for follow-up. (Synthetic demo record)',
    timeline: [
      {
        date: new Date('2026-07-08T16:20:00.000Z'),
        event: 'Estate supervisor submitted incident log to Lekki Division.',
        status: 'incident_reported',
        division: 'Lekki Division',
      },
      {
        date: new Date('2026-07-15T11:10:00.000Z'),
        event: 'Subject recorded as person of interest pending gate log verification.',
        status: 'person_of_interest',
        division: 'Lekki Division',
      },
    ],
  },

  // LAG100002 Chinedu Okafor (verified): 2 cases in 2 different divisions
  {
    lagId: 'LAG100002',
    caseRef: 'SYN-IKJ-2026-0004',
    originDivision: 'Ikeja Division',
    allegedOffence: 'Alleged vandalism',
    status: 'under_investigation',
    summary:
      'Damage to parked commercial vehicle reported near Ikeja bus terminal; statements collected from bystanders. (Synthetic demo record)',
    timeline: [
      {
        date: new Date('2026-01-20T08:45:00.000Z'),
        event: 'Vehicle owner reported damaged windscreen at Ikeja Division.',
        status: 'incident_reported',
        division: 'Ikeja Division',
      },
      {
        date: new Date('2026-02-02T15:00:00.000Z'),
        event: 'Investigating officer opened inquiry and requested CCTV footage.',
        status: 'under_investigation',
        division: 'Ikeja Division',
      },
    ],
  },
  {
    lagId: 'LAG100002',
    caseRef: 'SYN-LEK-2026-0005',
    originDivision: 'Lekki Division',
    allegedOffence: 'Alleged assault',
    status: 'arrested',
    summary:
      'Altercation reported outside a commercial plaza in Lekki; both parties interviewed and subject detained for processing. (Synthetic demo record)',
    timeline: [
      {
        date: new Date('2026-06-03T18:05:00.000Z'),
        event: 'Patrol unit responded to disturbance call at Lekki plaza.',
        status: 'incident_reported',
        division: 'Lekki Division',
      },
      {
        date: new Date('2026-06-04T10:30:00.000Z'),
        event: 'Medical report and witness statements added to case file.',
        status: 'under_investigation',
        division: 'Lekki Division',
      },
      {
        date: new Date('2026-06-11T12:00:00.000Z'),
        event: 'Subject detained at Lekki Division pending supervisor review.',
        status: 'arrested',
        division: 'Lekki Division',
      },
    ],
  },

  // LAG100003 Fatima Bello (verified): 1 case
  {
    lagId: 'LAG100003',
    caseRef: 'SYN-YAB-2026-0006',
    originDivision: 'Yaba Division',
    allegedOffence: 'Alleged theft',
    status: 'incident_reported',
    summary:
      'Complainant reported misplaced laptop at a shared workspace in Yaba and listed individuals present during the timeframe. (Synthetic demo record)',
    timeline: [
      {
        date: new Date('2026-08-14T11:20:00.000Z'),
        event: 'Initial complaint recorded at Yaba Division counter.',
        status: 'incident_reported',
        division: 'Yaba Division',
      },
      {
        date: new Date('2026-08-19T14:50:00.000Z'),
        event: 'Workspace attendance log attached to incident entry.',
        status: 'incident_reported',
        division: 'Yaba Division',
      },
    ],
  },

  // LAG100005 Ngozi Okeke (unverified): 2 cases in 2 divisions
  {
    lagId: 'LAG100005',
    caseRef: 'SYN-LEK-2026-0007',
    originDivision: 'Lekki Division',
    allegedOffence: 'Alleged fraud',
    status: 'under_investigation',
    summary:
      'Complaint filed regarding an unfulfilled supply invoice in Lekki; transaction records undergoing verification. (Synthetic demo record)',
    timeline: [
      {
        date: new Date('2026-09-02T09:15:00.000Z'),
        event: 'Supplier dispute complaint logged at Lekki Division.',
        status: 'incident_reported',
        division: 'Lekki Division',
      },
      {
        date: new Date('2026-09-10T13:00:00.000Z'),
        event: 'Subject named as person of interest on invoice paperwork.',
        status: 'person_of_interest',
        division: 'Lekki Division',
      },
      {
        date: new Date('2026-09-25T16:30:00.000Z'),
        event: 'Bank confirmation requested by investigating officer.',
        status: 'under_investigation',
        division: 'Lekki Division',
      },
    ],
  },
  {
    lagId: 'LAG100005',
    caseRef: 'SYN-YAB-2026-0008',
    originDivision: 'Yaba Division',
    allegedOffence: 'Alleged vandalism',
    status: 'person_of_interest',
    summary:
      'Signage damage reported along a commercial street in Yaba; subject noted in neighbourhood watch report. (Synthetic demo record)',
    timeline: [
      {
        date: new Date('2026-10-06T08:00:00.000Z'),
        event: 'Shop proprietor filed property damage report at Yaba Division.',
        status: 'incident_reported',
        division: 'Yaba Division',
      },
      {
        date: new Date('2026-10-14T15:40:00.000Z'),
        event: 'Subject listed as person of interest for follow-up interview.',
        status: 'person_of_interest',
        division: 'Yaba Division',
      },
    ],
  },

  // LAG100015 Funke Alabi (unverified): 1 case
  {
    lagId: 'LAG100015',
    caseRef: 'SYN-IKJ-2026-0009',
    originDivision: 'Ikeja Division',
    allegedOffence: 'Alleged trespass',
    status: 'under_investigation',
    summary:
      'Warehouse night guard in Ikeja reported unauthorized presence in loading bay; matter under routine investigation. (Synthetic demo record)',
    timeline: [
      {
        date: new Date('2026-11-03T07:30:00.000Z'),
        event: 'Night shift log submitted to Ikeja Division duty officer.',
        status: 'incident_reported',
        division: 'Ikeja Division',
      },
      {
        date: new Date('2026-11-12T10:15:00.000Z'),
        event: 'Subject listed as person of interest from visitor register.',
        status: 'person_of_interest',
        division: 'Ikeja Division',
      },
      {
        date: new Date('2026-11-18T14:00:00.000Z'),
        event: 'Investigating officer scheduled follow-up statements.',
        status: 'under_investigation',
        division: 'Ikeja Division',
      },
    ],
  },

  // LAG100021 Kemi Ajayi (verified): 2 cases
  {
    lagId: 'LAG100021',
    caseRef: 'SYN-YAB-2026-0010',
    originDivision: 'Yaba Division',
    allegedOffence: 'Alleged fraud',
    status: 'under_investigation',
    summary:
      'Written complaint regarding a disputed invoice payment in Yaba; matter under routine inquiry. (Synthetic demo record)',
    timeline: [
      {
        date: new Date('2026-03-04T00:00:00.000Z'),
        event: 'Complaint recorded',
        status: 'incident_reported',
        division: 'Yaba Division',
      },
      {
        date: new Date('2026-03-18T00:00:00.000Z'),
        event: 'Investigation opened',
        status: 'under_investigation',
        division: 'Yaba Division',
      },
    ],
  },
  {
    lagId: 'LAG100021',
    caseRef: 'SYN-LEK-2026-0011',
    originDivision: 'Lekki Division',
    allegedOffence: 'Alleged trespass',
    status: 'incident_reported',
    summary:
      'Report of unscheduled entry onto commercial premises in Lekki recorded at division desk. (Synthetic demo record)',
    timeline: [
      {
        date: new Date('2026-09-02T00:00:00.000Z'),
        event: 'Incident recorded',
        status: 'incident_reported',
        division: 'Lekki Division',
      },
    ],
  },

  // LAG100022 Umar Garba (verified): 1 case
  {
    lagId: 'LAG100022',
    caseRef: 'SYN-IKJ-2026-0012',
    originDivision: 'Ikeja Division',
    allegedOffence: 'Alleged theft',
    status: 'person_of_interest',
    summary:
      'Missing equipment reported at an office complex in Ikeja; identity noted for follow-up inquiry. (Synthetic demo record)',
    timeline: [
      {
        date: new Date('2026-05-11T00:00:00.000Z'),
        event: 'Complaint recorded',
        status: 'incident_reported',
        division: 'Ikeja Division',
      },
      {
        date: new Date('2026-06-01T00:00:00.000Z'),
        event: 'Linked to an open inquiry',
        status: 'person_of_interest',
        division: 'Ikeja Division',
      },
    ],
  },

  // LAG100023 Tope Akinola (verified): 2 cases
  {
    lagId: 'LAG100023',
    caseRef: 'SYN-IKJ-2026-0013',
    originDivision: 'Ikeja Division',
    allegedOffence: 'Alleged vandalism',
    status: 'charged_before_court',
    summary:
      'Property damage reported at a transit facility in Ikeja; file referred to court for hearing. (Synthetic demo record)',
    timeline: [
      {
        date: new Date('2026-02-09T00:00:00.000Z'),
        event: 'Incident recorded',
        status: 'incident_reported',
        division: 'Ikeja Division',
      },
      {
        date: new Date('2026-02-20T00:00:00.000Z'),
        event: 'Arrest event recorded',
        status: 'arrested',
        division: 'Ikeja Division',
      },
      {
        date: new Date('2026-04-15T00:00:00.000Z'),
        event: 'Matter referred to court',
        status: 'charged_before_court',
        division: 'Ikeja Division',
      },
    ],
  },
  {
    lagId: 'LAG100023',
    caseRef: 'SYN-LEK-2026-0014',
    originDivision: 'Lekki Division',
    allegedOffence: 'Alleged assault',
    status: 'under_investigation',
    summary:
      'Disturbance complaint filed following an altercation in Lekki; witness accounts under review. (Synthetic demo record)',
    timeline: [
      {
        date: new Date('2026-10-05T00:00:00.000Z'),
        event: 'Complaint recorded',
        status: 'incident_reported',
        division: 'Lekki Division',
      },
      {
        date: new Date('2026-10-22T00:00:00.000Z'),
        event: 'Investigation opened',
        status: 'under_investigation',
        division: 'Lekki Division',
      },
    ],
  },

  // LAG100025 Nneka Onyeka (unverified): 1 case
  {
    lagId: 'LAG100025',
    caseRef: 'SYN-YAB-2026-0015',
    originDivision: 'Yaba Division',
    allegedOffence: 'Alleged fraud',
    status: 'under_investigation',
    summary:
      'Disputed merchant transaction reported in Yaba; supporting documents under routine review. (Synthetic demo record)',
    timeline: [
      {
        date: new Date('2026-08-14T00:00:00.000Z'),
        event: 'Complaint recorded',
        status: 'incident_reported',
        division: 'Yaba Division',
      },
      {
        date: new Date('2026-09-10T00:00:00.000Z'),
        event: 'Investigation opened',
        status: 'under_investigation',
        division: 'Yaba Division',
      },
    ],
  },

  // LAG100027 Maryam Yusuf (verified): 1 case
  {
    lagId: 'LAG100027',
    caseRef: 'SYN-LEK-2026-0016',
    originDivision: 'Lekki Division',
    allegedOffence: 'Alleged theft',
    status: 'arrested',
    summary:
      'Missing retail stock reported at a shopping centre in Lekki; custody intake logged pending review. (Synthetic demo record)',
    timeline: [
      {
        date: new Date('2026-07-03T00:00:00.000Z'),
        event: 'Complaint recorded',
        status: 'incident_reported',
        division: 'Lekki Division',
      },
      {
        date: new Date('2026-07-04T00:00:00.000Z'),
        event: 'Arrest event recorded',
        status: 'arrested',
        division: 'Lekki Division',
      },
    ],
  },
]

async function validateManifestAgainstSandbox(): Promise<boolean> {
  const expectedFound = [...SEED_MANIFEST, ...CIVILIAN_IDS]
  const allLookupIds = [
    ...expectedFound.map((entry) => normalizeLagId(entry.lagId)),
    ...NONEXISTENT_IDS.map((lagId) => normalizeLagId(lagId)),
  ]

  const batchResults = await batchLookup(allLookupIds)
  const batchByLagId = new Map(
    batchResults.map((item) => [normalizeLagId(item.lagId), item]),
  )

  const mismatches: string[] = []

  for (const expected of expectedFound) {
    const normalizedId = normalizeLagId(expected.lagId)
    const actual = batchByLagId.get(normalizedId)

    if (!actual || actual.status !== 'FOUND' || !actual.identity) {
      mismatches.push(
        `${normalizedId}: status expected "FOUND", got "${actual?.status ?? 'MISSING'}"`,
      )
      continue
    }

    const diffs: string[] = []
    if (actual.identity.firstName !== expected.firstName) {
      diffs.push(
        `firstName expected "${expected.firstName}", got "${actual.identity.firstName}"`,
      )
    }
    if (actual.identity.lastName !== expected.lastName) {
      diffs.push(
        `lastName expected "${expected.lastName}", got "${actual.identity.lastName}"`,
      )
    }
    if (actual.identity.verificationStatus !== expected.verified) {
      diffs.push(
        `verificationStatus expected ${String(expected.verified)}, got ${String(actual.identity.verificationStatus)}`,
      )
    }

    if (diffs.length > 0) {
      mismatches.push(`${normalizedId}: ${diffs.join('; ')}`)
    }
  }

  for (const rawId of NONEXISTENT_IDS) {
    const normalizedId = normalizeLagId(rawId)
    const actual = batchByLagId.get(normalizedId)
    if (!actual || actual.status !== 'NOT_FOUND') {
      mismatches.push(
        `${normalizedId}: status expected "NOT_FOUND", got "${actual?.status ?? 'MISSING'}"`,
      )
    }
  }

  if (mismatches.length > 0) {
    console.error(
      'Seed aborted before touching database — LagID sandbox manifest mismatch(es):',
    )
    for (const line of mismatches) {
      console.error(`  - ${line}`)
    }
    return false
  }

  return true
}

async function runSeed(): Promise<void> {
  const manifestValid = await validateManifestAgainstSandbox()
  if (!manifestValid) {
    process.exitCode = 1
    return
  }

  await mongoose.connect(env.mongodbUri, {
    serverSelectionTimeoutMS: 8_000,
  })
  console.log('Mongo connected')

  try {
    await Case.init()
    await Case.deleteMany({ synthetic: true })

    const docsToInsert = CASE_TEMPLATES.map((tpl) => {
      const lastTimelineEntry = tpl.timeline[tpl.timeline.length - 1]
      if (!lastTimelineEntry) {
        throw new Error(`Template ${tpl.caseRef} has an empty timeline`)
      }

      return {
        lagId: normalizeLagId(tpl.lagId),
        caseRef: tpl.caseRef,
        originDivision: tpl.originDivision,
        allegedOffence: tpl.allegedOffence,
        status: tpl.status,
        lastUpdate: lastTimelineEntry.date,
        summary: tpl.summary,
        timeline: tpl.timeline,
        synthetic: true,
      }
    })

    const inserted = await Case.insertMany(docsToInsert)

    const countsByLagId = new Map<string, number>()
    for (const doc of inserted) {
      countsByLagId.set(doc.lagId, (countsByLagId.get(doc.lagId) ?? 0) + 1)
    }

    const summaryRows = [
      ...SEED_MANIFEST.map((item) => ({
        LagID: normalizeLagId(item.lagId),
        Name: `${item.firstName} ${item.lastName}`,
        Status: 'Suspect' as const,
        Verified: item.verified,
        CasesInserted: countsByLagId.get(normalizeLagId(item.lagId)) ?? 0,
      })),
      ...CIVILIAN_IDS.map((item) => ({
        LagID: normalizeLagId(item.lagId),
        Name: `${item.firstName} ${item.lastName}`,
        Status: 'Civilian' as const,
        Verified: item.verified,
        CasesInserted: countsByLagId.get(normalizeLagId(item.lagId)) ?? 0,
      })),
    ]

    console.log(
      `\nSeeded ${inserted.length} synthetic cases: ${SEED_MANIFEST.length} suspects, ${CIVILIAN_IDS.length} civilians with 0 cases:`,
    )
    console.table(summaryRows)

    const civilianLabel = CIVILIAN_IDS.map(
      (item) => `${item.lagId} (${item.firstName} ${item.lastName})`,
    ).join(', ')
    console.log(`Civilian IDs (0 cases): ${civilianLabel}`)
    console.log(
      `Non-existent IDs (404 demo): ${NONEXISTENT_IDS.join(', ')}`,
    )
  } finally {
    await mongoose.disconnect()
  }
}

runSeed().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : 'Unknown error'
  console.error(`Seed failed: ${message}`)
  process.exit(1)
})
