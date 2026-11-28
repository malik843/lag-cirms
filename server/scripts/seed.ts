import mongoose from 'mongoose'
import { env } from '../src/config/env.js'
import { normalizeLagId } from '../src/lib/lagId.js'
import {
  batchLookup,
  listIdentities,
  type SampleIdentityItem,
} from '../src/lib/lagIdClient.js'
import { Case, type CaseStatus } from '../src/models/Case.js'
import type { Division } from '../src/models/User.js'

interface TimelineSeed {
  date: Date
  event: string
  status: CaseStatus
  division: Division
}

interface CaseTemplate {
  slotIndex: number
  caseRef: string
  originDivision: Division
  allegedOffence: string
  status: CaseStatus
  summary: string
  timeline: TimelineSeed[]
}

const CASE_TEMPLATES: readonly CaseTemplate[] = [
  // Verified ID #1: 3 cases across all 3 divisions with different statuses
  {
    slotIndex: 0,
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
    slotIndex: 0,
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
    slotIndex: 0,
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

  // Verified ID #2: 2 cases in 2 different divisions
  {
    slotIndex: 1,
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
    slotIndex: 1,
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

  // Verified ID #3: 1 case
  {
    slotIndex: 2,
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

  // Unverified ID #1: 2 cases in 2 divisions
  {
    slotIndex: 3,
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
    slotIndex: 3,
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

  // Unverified ID #2: 1 case
  {
    slotIndex: 4,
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
]

async function collectAllIdentities(): Promise<SampleIdentityItem[]> {
  const all: SampleIdentityItem[] = []
  let page = 0

  while (true) {
    const res = await listIdentities({ page, limit: 100 })
    all.push(...res.items)
    if (res.totalPages === 0 || page + 1 >= res.totalPages) {
      break
    }
    page += 1
  }

  return all
}

async function runSeed(): Promise<void> {
  const allRecords = await collectAllIdentities()

  const verified = allRecords
    .filter((r) => r.verificationStatus === true)
    .slice(0, 3)
  const unverified = allRecords
    .filter((r) => r.verificationStatus === false)
    .slice(0, 2)

  if (verified.length < 3) {
    console.error(
      `Seed aborted: expected at least 3 verified identities from LagID sandbox, found ${verified.length}.`,
    )
    process.exit(1)
  }

  if (unverified.length < 2) {
    console.warn(
      `Warning: expected 2 unverified identities, but only ${unverified.length} found in sandbox. Proceeding with available records.`,
    )
  }

  const chosenSlots: Array<SampleIdentityItem | undefined> = [
    verified[0],
    verified[1],
    verified[2],
    unverified[0],
    unverified[1],
  ]

  const chosen = chosenSlots.filter(
    (item): item is SampleIdentityItem => item !== undefined,
  )

  const batchResults = await batchLookup(chosen.map((c) => c.lagId))
  const batchByLagId = new Map(
    batchResults.map((b) => [normalizeLagId(b.lagId), b]),
  )

  for (const item of chosen) {
    const match = batchByLagId.get(normalizeLagId(item.lagId))
    if (!match || match.status !== 'FOUND') {
      console.error(
        `Seed aborted: LagID ${item.lagId} returned status "${match?.status ?? 'MISSING'}" during batchLookup confirmation.`,
      )
      process.exit(1)
    }
  }

  await mongoose.connect(env.mongodbUri, {
    serverSelectionTimeoutMS: 8_000,
  })
  console.log('Mongo connected')

  try {
    await Case.init()
    await Case.deleteMany({ synthetic: true })

    const docsToInsert = CASE_TEMPLATES.flatMap((tpl) => {
      const target = chosenSlots[tpl.slotIndex]
      if (!target) return []

      const lastTimelineEntry = tpl.timeline[tpl.timeline.length - 1]
      if (!lastTimelineEntry) {
        throw new Error(`Template ${tpl.caseRef} has an empty timeline`)
      }

      return [
        {
          lagId: normalizeLagId(target.lagId),
          caseRef: tpl.caseRef,
          originDivision: tpl.originDivision,
          allegedOffence: tpl.allegedOffence,
          status: tpl.status,
          lastUpdate: lastTimelineEntry.date,
          summary: tpl.summary,
          timeline: tpl.timeline,
          synthetic: true,
        },
      ]
    })

    const inserted = await Case.insertMany(docsToInsert)

    const countsByLagId = new Map<string, number>()
    for (const doc of inserted) {
      countsByLagId.set(doc.lagId, (countsByLagId.get(doc.lagId) ?? 0) + 1)
    }

    const summaryRows = chosen.map((item) => ({
      LagID: normalizeLagId(item.lagId),
      FirstName: item.firstName,
      LastName: item.lastName,
      Verified: item.verificationStatus,
      CasesInserted: countsByLagId.get(normalizeLagId(item.lagId)) ?? 0,
    }))

    console.log(
      `\nSeeded ${inserted.length} synthetic cases across ${chosen.length} LagIDs:`,
    )
    console.table(summaryRows)
  } finally {
    await mongoose.disconnect()
  }
}

runSeed().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : 'Unknown error'
  console.error(`Seed failed: ${message}`)
  process.exit(1)
})
