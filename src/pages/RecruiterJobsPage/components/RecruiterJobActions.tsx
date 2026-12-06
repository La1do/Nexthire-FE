import type { MouseEvent } from 'react'
import { useLocale } from '../../../i18n'
import { planCopy } from './requirement-plan/planCopy'
import { Button } from '../../_components'
import { Link, useLocation } from 'react-router-dom'
import type { RecruiterJobsTranslations } from '../../../i18n/types'
import type { RecruiterJobResponse } from '../../../types/job.types'
import type { RecruiterJobAction, RecruiterJobActionState } from '../types'
import { getAvailableJobActions } from '../utils/recruiterJobsData'

type RecruiterJobActionsProps = {
  actionState: RecruiterJobActionState
  editHref?: string
  includePublicLink?: boolean
  job: RecruiterJobResponse
  onAction: (job: RecruiterJobResponse, action: RecruiterJobAction) => void
  onSelect?: () => void
  translations: RecruiterJobsTranslations
}

const ACTION_LOADING_LABELS: Record<RecruiterJobAction, keyof RecruiterJobsTranslations['actions']> = {
  close: 'closing',
  delete: 'deleting',
  republish: 'republishing',
  submit: 'submitting',
  unpublish: 'unpublishing',
}

const ACTION_LABELS: Record<RecruiterJobAction, keyof RecruiterJobsTranslations['actions']> = {
  close: 'close',
  delete: 'delete',
  republish: 'republish',
  submit: 'submit',
  unpublish: 'unpublish',
}

export function RecruiterJobActions({
  actionState,
  editHref,
  includePublicLink,
  job,
  onAction,
  onSelect,
  translations,
}: RecruiterJobActionsProps) {
  const { locale } = useLocale()
  const location = useLocation()
  const actions = getAvailableJobActions(job)

  const canEdit = Boolean(editHref) && (job.status === 'DRAFT' || job.status === 'PUBLISHED')

  function handleLinkClick(event: MouseEvent<HTMLAnchorElement>) {
    event.stopPropagation()
    onSelect?.()
  }

  return (
    <div className="recruiter-job-actions">
      {includePublicLink && job.status === 'PUBLISHED' && (
        <Link className="recruiter-job-edit-link recruiter-job-action" onClick={handleLinkClick} to={`/recruiter/jobs/${job.id}/preview`}>
          {translations.actions.viewPublic}
        </Link>
      )}
      <Link className="recruiter-job-edit-link recruiter-job-action" onClick={handleLinkClick} to={'/recruiter/jobs/' + job.id + '#requirement-plan'}>{planCopy[locale].title}</Link>
      {canEdit && editHref ? (
        <Link
          className="recruiter-job-edit-link recruiter-job-action"
          onClick={handleLinkClick}
          state={{ from: location.pathname }}
          to={editHref}
        >
          {translations.actions.edit}
        </Link>
      ) : null}
      {actions.map((action) => {
        const isLoading = actionState?.jobId === job.id && actionState.action === action
        const label = isLoading
          ? translations.actions[ACTION_LOADING_LABELS[action]]
          : translations.actions[ACTION_LABELS[action]]

        return (
          <Button
            className={`recruiter-job-action recruiter-job-action--${action}`}
            disabled={Boolean(actionState)}
            key={action}
            onClick={(event) => {
              event.stopPropagation()
              onSelect?.()
              onAction(job, action)
            }}
            type="button"
            variant="secondary"
          >
            {label}
          </Button>
        )
      })}
    </div>
  )
}
