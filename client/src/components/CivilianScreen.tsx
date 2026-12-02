import { Clock, FolderSearch, Search, UserRound } from 'lucide-react'
import type { IdentityDetails, RecordsResponse } from '../types'
import { formatLocalDateTime, formatServerMessage } from '../utils/format'
import { IdentityDetailsPanel } from './IdentityDetailsPanel'
import {
  Avatar,
  Button,
  Card,
  Footnote,
  InfoBar,
  PageHeader,
  PersonStatusBadge,
} from './ui'

interface CivilianScreenProps {
  data: RecordsResponse
  details: IdentityDetails | null
  onNewSearch: () => void
}

export function CivilianScreen({
  data,
  details,
  onNewSearch,
}: CivilianScreenProps) {
  const noticeMessage = formatServerMessage(
    data.notice ??
      `No matching record found in connected sources as of ${data.asOf}.`,
  )

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Civilian record check"
        title="No Linked Case Records"
        subtitle="This LagID is recorded as a civilian with no linked case records in participating divisions."
        icon={<UserRound className="h-4 w-4" />}
      />

      <Card className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <Avatar
            firstName={data.identity.firstName}
            lastName={data.identity.lastName}
          />
          <div className="min-w-0">
            <p className="truncate text-base font-semibold text-ink">
              {data.identity.firstName} {data.identity.lastName}
            </p>
            <p className="mt-0.5 font-mono text-xs text-muted">
              {data.identity.lagId}
            </p>
          </div>
          <PersonStatusBadge linkedCaseCount={0} />
        </div>

        <Button type="button" variant="secondary" onClick={onNewSearch}>
          <Search aria-hidden="true" className="h-4 w-4" />
          New search
        </Button>
      </Card>

      <InfoBar icon={<Clock className="h-4 w-4" />}>
        Records reflect participating divisions only, as of{' '}
        {formatLocalDateTime(data.asOf)}.
      </InfoBar>

      <Card className="p-6">
        <div className="flex flex-col items-center py-6 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-canvas text-subtle">
            <FolderSearch aria-hidden="true" className="h-7 w-7" />
          </span>
          <p className="mt-4 text-xs font-semibold uppercase tracking-[0.14em] text-subtle">
            Civilian
          </p>
          <h2 className="mt-1 text-lg font-semibold text-ink">
            No linked case records
          </h2>
          <p className="mt-2 max-w-xl text-sm leading-6 text-muted">
            {noticeMessage}
          </p>
          <p className="mt-1 max-w-xl text-sm leading-6 text-muted">
            Results reflect participating divisions only. A division may not be
            connected.
          </p>
        </div>
      </Card>

      <Card>
        <div className="border-b border-line px-5 py-4">
          <h2 className="text-base font-semibold text-ink">Identity details</h2>
          <p className="mt-0.5 text-xs text-muted">
            Full profile as held by the LagID identity service.
          </p>
        </div>
        <div className="p-5 sm:p-6">
          <IdentityDetailsPanel
            details={details}
            fallback={data.identity}
          />
        </div>
      </Card>

      <Footnote>
        A LagID is an identity pointer, not proof that a person has committed an
        offence. Arrest is not conviction. Status labels describe procedural
        stage only. No outcome or finding of guilt is shown here.
      </Footnote>

      <div>
        <Button type="button" onClick={onNewSearch}>
          <Search aria-hidden="true" className="h-4 w-4" />
          New search
        </Button>
      </div>
    </div>
  )
}
