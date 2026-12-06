import { EllipsisVertical } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { RecruiterJobsTranslations } from '../../../i18n/types'
import type { RecruiterJobResponse } from '../../../types/job.types'
import type { RecruiterJobAction, RecruiterJobActionState } from '../types'
import { RecruiterJobActions } from './RecruiterJobActions'
import './recruiter-job-action-menu.css'

type RecruiterJobActionMenuProps = {
  actionState: RecruiterJobActionState
  includePublicLink?: boolean
  job: RecruiterJobResponse
  onAction: (job: RecruiterJobResponse, action: RecruiterJobAction) => void
  translations: RecruiterJobsTranslations
}

export function RecruiterJobActionMenu({ actionState, includePublicLink, job, onAction, translations }: RecruiterJobActionMenuProps) {
  const [open, setOpen] = useState(false)
  const menuId = useId()
  const container = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const label = `${translations.table.actions}: ${job.title}`

  useEffect(() => {
    if (!open) return
    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !container.current?.contains(event.target)) {
        setOpen(false)
      }
    }
    document.addEventListener('pointerdown', closeOutside)
    return () => document.removeEventListener('pointerdown', closeOutside)
  }, [open])

  useLayoutEffect(() => {
    const menu = panel.current
    if (!open || !menu) return
    menu.showPopover?.()

    function positionMenu(menuElement: HTMLDivElement) {
      const anchor = trigger.current?.getBoundingClientRect()
      if (!anchor) return

      const { clientHeight, clientWidth } = document.documentElement
      const gap = 6
      const inset = 8
      if (anchor.bottom <= 0 || anchor.top >= clientHeight) {
        setOpen(false)
        return
      }

      const aboveSpace = Math.max(0, anchor.top - gap - inset)
      const belowSpace = Math.max(0, clientHeight - anchor.bottom - gap - inset)
      const above = menuElement.scrollHeight + 2 > belowSpace && aboveSpace > belowSpace
      const width = menuElement.getBoundingClientRect().width
      const left = Math.max(inset, Math.min(anchor.right - width, clientWidth - width - inset))

      menuElement.style.left = `${left}px`
      menuElement.style.maxHeight = `${Math.floor(above ? aboveSpace : belowSpace)}px`
      menuElement.style.top = above ? 'auto' : `${anchor.bottom + gap}px`
      menuElement.style.bottom = above ? `${clientHeight - anchor.top + gap}px` : 'auto'
    }

    const updatePosition = () => positionMenu(menu)
    updatePosition()
    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)
    return () => {
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
      menu.hidePopover?.()
    }
  }, [open])

  function closeAndFocus() {
    setOpen(false)
    trigger.current?.focus()
  }

  return (
    <div
      className="recruiter-job-action-menu"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
      }}
      onKeyDown={(event) => {
        if (open && event.key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          closeAndFocus()
        }
      }}
      ref={container}
    >
      <button
        aria-controls={menuId}
        aria-expanded={open}
        aria-label={label}
        className="recruiter-job-action-menu__trigger"
        onClick={() => setOpen((current) => !current)}
        ref={trigger}
        title={label}
        type="button"
      >
        <EllipsisVertical aria-hidden="true" size={18} />
      </button>
      <div
        className="recruiter-job-action-menu__panel"
        hidden={!open}
        id={menuId}
        popover="manual"
        ref={panel}
      >
        {open && (
          <RecruiterJobActions
            actionState={actionState}
            includePublicLink={includePublicLink}
            editHref={`/recruiter/jobs/${job.id}/edit`}
            job={job}
            onAction={onAction}
            onSelect={closeAndFocus}
            translations={translations}
          />
        )}
      </div>
    </div>
  )
}
