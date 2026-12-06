import { ArrowLeft, ListChecks } from 'lucide-react'
import { planCopy } from '../RecruiterJobsPage/components/requirement-plan/planCopy'
import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { useToast } from '../../context'
import { useLocale, useTranslations } from '../../i18n'
import { getApiErrorEnvelope } from '../../lib/api/apiError'
import { categoryService } from '../../services/category.service'
import { companyService } from '../../services/company.service'
import { jobService } from '../../services/job.service'
import type { CompanyResponse, CompanyStatus } from '../../types/company.types'
import type { PublicCategory, RecruiterJobResponse } from '../../types/job.types'
import { Button, ConfirmModal } from '../_components'
import { useEditorNavigationGuard } from '../AdminCvTemplateEditorPage/useEditorNavigationGuard'
import { JobPostCompanyGate } from './components/JobPostCompanyGate'
import { JobPostForm } from './components/JobPostForm'
import './recruiter-job-create-page.css'
import { JobPostPreview } from './components/JobPostPreview'
import { JobPostReviewDialog } from './components/JobPostReviewDialog'
import type {
  JobPostAction,
  JobPostFieldErrors,
  JobPostFormValues,
} from './types'
import {
  createJobPostPayload,
  createJobPostUpdatePayload,
  createPublishedJobUpdatePayload,
} from './utils/jobPostPayload'
import { validateJobPostForm } from './utils/jobPostValidation'
import { formatApiDateToDisplay, parseDisplayDate } from './utils/jobPostInput'

type CompanyGateStatus = CompanyStatus | 'NO_COMPANY'

function createInitialJobPostValues(): JobPostFormValues {
  return {
    title: '',
    categoryId: '',
    employmentType: '',
    workingType: '',
    experienceLevel: '',
    location: '',
    salaryMin: '',
    salaryMax: '',
    salaryCurrency: 'VND',
    isSalaryVisible: true,
    deadline: '',
    numberOfOpenings: '',
    skills: [],
    skillInput: '',
    description: '',
    requirements: '',
    benefits: '',
  }
}


function mapJobToPostValues(job: RecruiterJobResponse): JobPostFormValues {
  return {
    title: job.title,
    categoryId: job.categoryId ?? '',
    employmentType: job.employmentType ?? '',
    workingType: job.workingType ?? '',
    experienceLevel: job.experienceLevel ?? '',
    location: job.location ?? '',
    salaryMin: job.salaryMin == null ? '' : String(job.salaryMin),
    salaryMax: job.salaryMax == null ? '' : String(job.salaryMax),
    salaryCurrency: job.salaryCurrency === 'USD' || job.salaryCurrency === 'JPY' ? job.salaryCurrency : 'VND',
    isSalaryVisible: job.isSalaryVisible,
    deadline: formatApiDateToDisplay(job.deadline),
    numberOfOpenings: job.numberOfOpenings == null ? '' : String(job.numberOfOpenings),
    skills: job.skills,
    skillInput: '',
    description: job.description ?? '',
    requirements: job.requirements ?? '',
    benefits: job.benefits ?? '',
  }
}

function createPayloadKey(values: JobPostFormValues) {
  return JSON.stringify(createJobPostPayload(values))
}

const INITIAL_JOB_POST_PAYLOAD_KEY = createPayloadKey(createInitialJobPostValues())

function isCompanyNotFound(error: unknown) {
  const code = getApiErrorEnvelope(error)?.error.code
  return code?.includes('NOT_FOUND') ?? false
}

export function RecruiterJobCreatePage() {
  const { id: editJobId } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const toast = useToast()
  const queryClient = useQueryClient()
  const { locale } = useLocale()
  const { pages } = useTranslations()
  const content = pages.recruiterJobCreate
  const isEditMode = Boolean(editJobId)
  const [categories, setCategories] = useState<PublicCategory[]>([])
  const [categoryWarning, setCategoryWarning] = useState<string | undefined>(undefined)
  const [company, setCompany] = useState<CompanyResponse | null>(null)
  const [loadError, setLoadError] = useState<string | undefined>(undefined)
  const [isLoading, setLoading] = useState(true)
  const [values, setValues] = useState<JobPostFormValues>(() => createInitialJobPostValues())
  const [errors, setErrors] = useState<JobPostFieldErrors>({})
  const [submitError, setSubmitError] = useState<string | undefined>(undefined)
  const [submittingAction, setSubmittingAction] = useState<JobPostAction | undefined>(undefined)
  const [draftJob, setDraftJob] = useState<RecruiterJobResponse | undefined>(undefined)
  const [draftPayloadKey, setDraftPayloadKey] = useState<string | undefined>(undefined)
  const [isReviewDialogOpen, setReviewDialogOpen] = useState(false)
  const [isSigningOut, setSigningOut] = useState(false)

  const loadPageData = useCallback(async () => {
    setLoading(true)
    setLoadError(undefined)
    setCategoryWarning(undefined)

    const [companyResult, categoriesResult] = await Promise.allSettled([
      companyService.getMyCompany(),
      categoryService.getCategories(),
    ])

    if (companyResult.status === 'fulfilled') {
      setCompany(companyResult.value)
    } else if (isCompanyNotFound(companyResult.reason)) {
      setCompany(null)
    } else {
      setLoadError(getApiErrorEnvelope(companyResult.reason)?.error.message ?? content.states.errorDescription)
    }

    if (categoriesResult.status === 'fulfilled') {
      setCategories(categoriesResult.value)
    } else {
      setCategories([])
      setCategoryWarning(content.states.categoryFallback)
    }

    if (editJobId) {
      try {
        const job = await jobService.getRecruiterJobById(editJobId)

        if (job.status !== 'DRAFT' && job.status !== 'PUBLISHED') {
          setLoadError(content.states.editDraftOnly)
        } else {
          const nextValues = mapJobToPostValues(job)
          setValues(nextValues)
          setDraftJob(job)
          setDraftPayloadKey(createPayloadKey(nextValues))
        }
      } catch (error) {
        setLoadError(getApiErrorEnvelope(error)?.error.message ?? content.states.editErrorDescription)
      }
    }

    setLoading(false)
  }, [
    content.states.categoryFallback,
    content.states.editDraftOnly,
    content.states.editErrorDescription,
    content.states.errorDescription,
    editJobId,
  ])

  useEffect(() => {
    void loadPageData()
  }, [loadPageData])

  const isPublishedEdit = draftJob?.status === 'PUBLISHED'
  const currentJobId = editJobId ?? draftJob?.id
  const formDescription = isPublishedEdit
    ? content.hero.publishedEditDescription
    : isEditMode ? content.hero.editDescription : content.hero.description
  const companyStatus: CompanyGateStatus = company?.status ?? 'NO_COMPANY'
  const companyName = company?.name ?? content.preview.labels.company
  const currentPayloadKey = createPayloadKey(values)
  const hasUnsavedChanges = currentPayloadKey !== (draftPayloadKey ?? INITIAL_JOB_POST_PAYLOAD_KEY)
  const hasUnfinishedInput = Boolean(values.skillInput.trim() || (values.deadline && !parseDisplayDate(values.deadline)))
  const protectForm = !isLoading && !isSigningOut && (hasUnsavedChanges || hasUnfinishedInput)
  const { isPromptOpen, confirmLeave, cancelLeave, requestGuardedAction, runWithoutGuard } =
    useEditorNavigationGuard(protectForm)

  useEffect(() => {
    if (!protectForm) return

    function confirmSignOut(event: Event) {
      const proceed = (event as CustomEvent<() => void>).detail
      event.preventDefault()
      requestGuardedAction(() => {
        setSigningOut(true)
        proceed()
      })
    }

    window.addEventListener('recruiter-before-logout', confirmSignOut)
    return () => window.removeEventListener('recruiter-before-logout', confirmSignOut)
  }, [protectForm, requestGuardedAction])

  const previewSaveStateLabel = submittingAction === 'draft'
    ? content.form.actions.savingDraft
    : !draftJob
      ? content.form.actions.notSavedYet
      : hasUnsavedChanges
      ? content.form.actions.unsavedChanges
      : content.form.actions.saved

  const handleFieldChange = useCallback(
    <TField extends keyof JobPostFormValues>(field: TField, value: JobPostFormValues[TField]) => {
      setValues((currentValues) => ({
        ...currentValues,
        [field]: value,
      }))
      setErrors((currentErrors) => {
        if (!currentErrors[field]) {
          return currentErrors
        }

        const nextErrors = { ...currentErrors }
        delete nextErrors[field]
        return nextErrors
      })
      setSubmitError(undefined)
    },
    [],
  )

  const handleAddSkill = useCallback(() => {
    setValues((currentValues) => {
      const nextSkills = currentValues.skillInput
        .split(',')
        .map((skill) => skill.trim())
        .filter(Boolean)
        .filter((skill) => !currentValues.skills.includes(skill))

      if (!nextSkills.length) {
        return {
          ...currentValues,
          skillInput: '',
        }
      }

      return {
        ...currentValues,
        skillInput: '',
        skills: [...currentValues.skills, ...nextSkills],
      }
    })
    setErrors((currentErrors) => {
      if (!currentErrors.skills) {
        return currentErrors
      }

      const nextErrors = { ...currentErrors }
      delete nextErrors.skills
      return nextErrors
    })
    setSubmitError(undefined)
  }, [])

  const handleRemoveSkill = useCallback((skill: string) => {
    setValues((currentValues) => ({
      ...currentValues,
      skills: currentValues.skills.filter((currentSkill) => currentSkill !== skill),
    }))
  }, [])

  const handleReset = useCallback(() => {
    if (isEditMode && draftJob) {
      const nextValues = mapJobToPostValues(draftJob)
      setValues(nextValues)
      setErrors({})
      setSubmitError(undefined)
      setDraftPayloadKey(createPayloadKey(nextValues))
      return
    }

    setValues(createInitialJobPostValues())
    setErrors({})
    setSubmitError(undefined)
    setDraftJob(undefined)
    setDraftPayloadKey(undefined)
  }, [draftJob, isEditMode])

  const handleSubmit = useCallback(
    async (action: JobPostAction) => {
      const effectiveAction: JobPostAction = isPublishedEdit ? 'draft' : action
      const validationMode = effectiveAction === 'submit' ? 'submit' : 'draft'
      const nextErrors = validateJobPostForm(values, content.validation, validationMode)

      if (Object.keys(nextErrors).length) {
        setErrors(nextErrors)
        setSubmitError(content.form.submitError)
        toast.error(content.form.submitError)
        return false
      }

      const payload = createJobPostPayload(values)
      const payloadKey = JSON.stringify(payload)

      setSubmittingAction(effectiveAction)
      setSubmitError(undefined)

      try {
        let job = draftJob

        if (!job) {
          job = await jobService.createRecruiterJob(payload)
        } else if (draftPayloadKey !== payloadKey) {
          const savedPayload = createJobPostPayload(mapJobToPostValues(job))
          const updatePayload = isPublishedEdit
            ? createPublishedJobUpdatePayload(payload, savedPayload)
            : createJobPostUpdatePayload(payload, savedPayload)

          if (Object.keys(updatePayload).length) {
            job = await jobService.updateRecruiterJob(job.id, updatePayload)
          }
        }

        setDraftJob(job)
        setDraftPayloadKey(payloadKey)

        if (effectiveAction === 'submit') {
          job = await jobService.submitRecruiterJob(job.id)
          setDraftJob(job)

          void queryClient.invalidateQueries({ queryKey: ['recruiter-jobs'] })
          void queryClient.invalidateQueries({ queryKey: ['recruiter-job-status-counts'] })
          void queryClient.invalidateQueries({ queryKey: ['recruiter-dashboard'] })

          toast.success(content.form.successDescription, {
            title: content.form.successSubmit,
          })

          setReviewDialogOpen(false)

          const fromPath = (location.state as { from?: string } | null)?.from
          runWithoutGuard(() => {
            if (fromPath) {
              navigate(fromPath)
            } else if (window.history.length > 1 && window.history.state?.idx > 0) {
              navigate(-1)
            } else if (isEditMode && editJobId) {
              navigate(`/recruiter/jobs/${editJobId}`)
            } else {
              navigate('/recruiter/jobs')
            }
          })

          return true
        }

        void queryClient.invalidateQueries({ queryKey: ['recruiter-jobs'] })
        void queryClient.invalidateQueries({ queryKey: ['recruiter-job-status-counts'] })
        void queryClient.invalidateQueries({ queryKey: ['recruiter-dashboard'] })

        toast.success(isPublishedEdit ? content.form.actions.saved : content.form.successDraft)

        if (!isEditMode && job?.id) {
          runWithoutGuard(() => navigate(`/recruiter/jobs/${job.id}/edit`, { replace: true }))
        }

        return true
      } catch (error) {
        const message = getApiErrorEnvelope(error)?.error.message ?? content.form.submitError
        setSubmitError(message)
        toast.error(message)
        return false
      } finally {
        setSubmittingAction(undefined)
      }
    },
    [
      content.form.actions.saved,
      content.form.submitError,
      content.form.successDescription,
      content.form.successDraft,
      content.form.successSubmit,
      content.validation,
      draftJob,
      draftPayloadKey,
      editJobId,
      isEditMode,
      isPublishedEdit,
      location.state,
      navigate,
      queryClient,
      runWithoutGuard,
      toast,
      values,
    ],
  )

  const handleRequestReview = useCallback(() => {
    const nextErrors = validateJobPostForm(values, content.validation)

    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors)
      setSubmitError(content.form.submitError)
      toast.error(content.form.submitError)
      return
    }

    setSubmitError(undefined)
    setReviewDialogOpen(true)
  }, [content.form.submitError, content.validation, toast, values])

  const handleSaveDraftFromReview = useCallback(async () => {
    const isSaved = await handleSubmit('draft')

    if (isSaved) {
      setReviewDialogOpen(false)
    }
  }, [handleSubmit])

  const handleSubmitFromReview = useCallback(async () => {
    const isSubmitted = await handleSubmit('submit')

    if (isSubmitted) {
      setReviewDialogOpen(false)
    }
  }, [handleSubmit])

  if (loadError) {
    return (
      <div className="recruiter-job-create-page">
        <section className="job-post-state recruiter-panel">
          <h2>{content.states.errorTitle}</h2>
          <p>{loadError}</p>
          <Button onClick={() => void loadPageData()}>{content.states.retry}</Button>
        </section>
      </div>
    )
  }

  return (
    <div className="recruiter-job-create-page">
      <div className="job-post-page-actions">
        <p className="recruiter-page-subtitle">{formDescription}</p>
        <div className="job-post-page-actions__links">
          <Link
            className="job-post-page-actions__link"
            to={editJobId ? `/recruiter/jobs/${editJobId}` : '/recruiter/jobs'}
          >
            <ArrowLeft aria-hidden="true" size={16} />
            {isEditMode ? content.hero.backToDetail : content.hero.backAction}
          </Link>
          {currentJobId && (
            <Link className="job-post-page-actions__link" to={`/recruiter/jobs/${currentJobId}#requirement-plan`}>
              <ListChecks aria-hidden="true" size={16} />
              {planCopy[locale].title}
            </Link>
          )}
        </div>
      </div>

      <JobPostCompanyGate isLoading={isLoading} status={companyStatus} translations={content.gate}>
        <div className="job-post-workspace">
          <JobPostForm
            categories={categories}
            categoryWarning={categoryWarning}
            errors={errors}
            hasUnsavedChanges={hasUnsavedChanges}
            isPublishedEdit={isPublishedEdit}
            onAddSkill={handleAddSkill}
            onChange={handleFieldChange}
            onRemoveSkill={handleRemoveSkill}
            onRequestReview={handleRequestReview}
            onReset={isEditMode ? undefined : handleReset}
            onSubmit={(action) => void handleSubmit(action)}
            submitError={submitError}
            submittingAction={submittingAction}
            translations={content}
            values={values}
          />
          <JobPostPreview
            categories={categories}
            companyName={companyName}
            emptySkillsLabel={content.form.fields.skills.empty}
            hasSavedDraft={Boolean(draftJob)}
            hasUnsavedChanges={hasUnsavedChanges}
            locale={locale}
            noCategoryLabel={content.form.options.noCategory}
            optionLabels={content.form.options}
            saveStateLabel={previewSaveStateLabel}
            submittingAction={submittingAction}
            translations={content.preview}
            values={values}
          />
        </div>
        <JobPostReviewDialog
          categories={categories}
          companyName={companyName}
          emptySkillsLabel={content.form.fields.skills.empty}
          isOpen={isReviewDialogOpen}
          locale={locale}
          noCategoryLabel={content.form.options.noCategory}
          onClose={() => setReviewDialogOpen(false)}
          onSaveDraft={() => void handleSaveDraftFromReview()}
          onSubmitReview={() => void handleSubmitFromReview()}
          optionLabels={content.form.options}
          submittingAction={submittingAction}
          translations={content}
          values={values}
        />
      </JobPostCompanyGate>

      <ConfirmModal
        cancelLabel={content.leave.cancel}
        confirmLabel={content.leave.confirm}
        description={content.leave.description}
        isOpen={isPromptOpen}
        onCancel={cancelLeave}
        onConfirm={confirmLeave}
        title={content.leave.title}
      />
    </div>
  )
}
