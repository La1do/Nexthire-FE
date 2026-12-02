import { useEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { companyService } from '../../services/company.service'
import { useTranslations } from '../../i18n/useTranslations'
import { useToast } from '../../context'
import type { CompanyResponse } from '../../types/company.types'
import { CompanyLogoMark } from '../_components'
import { CompanyProfilePreview } from './components/CompanyProfilePreview'
import './recruiter-company.css'

type CompanyFormValues = {
  description: string
  mission: string
  culture: string
  valuesText: string
  perksText: string
  industry: string
  size: string
  foundedYear: string
  website: string
  address: string
}

const EMPTY_FORM: CompanyFormValues = {
  description: '',
  mission: '',
  culture: '',
  valuesText: '',
  perksText: '',
  industry: '',
  size: '',
  foundedYear: '',
  website: '',
  address: '',
}

const MAX_COMPANY_IMAGE_BYTES = 5 * 1024 * 1024
const ACCEPTED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

function toFormValues(company: CompanyResponse): CompanyFormValues {
  return {
    description: company.description ?? '',
    mission: company.mission ?? '',
    culture: company.culture ?? '',
    valuesText: (company.values ?? []).join('\n'),
    perksText: (company.perks ?? []).join('\n'),
    industry: company.industry ?? '',
    size: company.size ?? '',
    foundedYear: company.foundedYear ? String(company.foundedYear) : '',
    website: company.website ?? '',
    address: company.address ?? '',
  }
}

function parseLines(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean),
    ),
  )
}

function isValidUrl(value: string): boolean {
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

function getCompanyInitials(name: string) {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  return ((parts[0]?.[0] ?? 'N') + (parts[1]?.[0] ?? parts[0]?.[1] ?? 'H')).toUpperCase()
}

export function RecruiterCompanyPage() {
  const { pages } = useTranslations()
  const copy = pages.recruiterCompany
  const toast = useToast()
  const queryClient = useQueryClient()

  const [values, setValues] = useState<CompanyFormValues>(EMPTY_FORM)
  const [logoUrl, setLogoUrl] = useState('')
  const [logoFile, setLogoFile] = useState<File | null>(null)
  const [logoPreviewUrl, setLogoPreviewUrl] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const [isReviewOpen, setIsReviewOpen] = useState(false)

  const logoInputRef = useRef<HTMLInputElement | null>(null)

  const companyQuery = useQuery({
    queryKey: ['companies', 'mine'],
    queryFn: () => companyService.getMyCompany(),
  })

  useEffect(() => {
    if (!companyQuery.data) return
    setValues(toFormValues(companyQuery.data))
    setLogoUrl(companyQuery.data.logoUrl ?? '')
    setLogoFile(null)
    setFieldErrors({})
    setFormError('')
  }, [companyQuery.data])

  useEffect(() => {
    if (!logoFile) {
      setLogoPreviewUrl('')
      return
    }
    const objectUrl = URL.createObjectURL(logoFile)
    setLogoPreviewUrl(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [logoFile])

  useEffect(() => {
    if (!isReviewOpen) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsReviewOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isReviewOpen])

  const updateMutation = useMutation({
    mutationFn: async (nextValues: CompanyFormValues) => {
      const currentCompany = companyQuery.data
      if (!currentCompany) throw new Error('Company not loaded')

      let nextLogoUrl = logoUrl.trim() || null

      if (logoFile) {
        const uploadedLogo = await companyService.uploadLogo(currentCompany.id, logoFile)
        nextLogoUrl = uploadedLogo.logoUrl ?? uploadedLogo.logo ?? null
      }

      return companyService.updateCompany(currentCompany.id, {
        description: nextValues.description.trim() || null,
        mission: nextValues.mission.trim() || null,
        culture: nextValues.culture.trim() || null,
        values: parseLines(nextValues.valuesText),
        perks: parseLines(nextValues.perksText),
        logo: nextLogoUrl,
        industry: nextValues.industry.trim() || null,
        size: nextValues.size.trim() || null,
        foundedYear: nextValues.foundedYear.trim()
          ? Number(nextValues.foundedYear.trim())
          : null,
        website: nextValues.website.trim() || null,
        address: nextValues.address.trim() || null,
      })
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(['companies', 'mine'], updated)
      setValues(toFormValues(updated))
      setLogoUrl(updated.logoUrl ?? '')
      setLogoFile(null)
      setFieldErrors({})
      setFormError('')
      toast.success(copy.messages.saveSuccess)
    },
    onError: (err) => {
      const message =
        err instanceof Error && err.message ? err.message : copy.messages.saveError
      setFormError(message)
      toast.error(message)
    },
  })

  const company = companyQuery.data
  const parsedValues = useMemo(() => parseLines(values.valuesText), [values.valuesText])
  const parsedPerks = useMemo(() => parseLines(values.perksText), [values.perksText])

  const effectiveLogoUrl = logoPreviewUrl || logoUrl.trim() || null
  const isApproved = company?.status === 'APPROVED'
  const statusLabel = isApproved
    ? copy.statusBadge.APPROVED
    : copy.statusBadge[company?.status ?? 'PENDING']

  const previewData = useMemo(
    () => ({
      name: company?.name ?? '',
      logoUrl: effectiveLogoUrl,
      statusLabel,
      isApproved,
      description: values.description,
      foundedYear: values.foundedYear,
      size: values.size,
      industry: values.industry,
      address: values.address,
      website: values.website,
      mission: values.mission,
      culture: values.culture,
      values: parsedValues,
      perks: parsedPerks,
    }),
    [
      company?.name,
      effectiveLogoUrl,
      statusLabel,
      isApproved,
      values,
      parsedValues,
      parsedPerks,
    ],
  )

  const handleFieldChange = (field: keyof CompanyFormValues, nextValue: string) => {
    setValues((prev) => ({ ...prev, [field]: nextValue }))
    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const next = { ...prev }
        delete next[field]
        return next
      })
    }
  }

  const handleSelectLogo = (file: File | undefined) => {
    if (!file) return
    if (!ACCEPTED_IMAGE_TYPES.has(file.type)) {
      setFieldErrors((prev) => ({
        ...prev,
        logoUrl: copy.validation.invalidImageType,
      }))
      return
    }
    if (file.size > MAX_COMPANY_IMAGE_BYTES) {
      setFieldErrors((prev) => ({
        ...prev,
        logoUrl: copy.validation.imageTooLarge,
      }))
      return
    }
    setLogoFile(file)
    setFieldErrors((prev) => {
      const next = { ...prev }
      delete next.logoUrl
      return next
    })
  }

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const nextErrors: Record<string, string> = {}

    if (values.website.trim() && !isValidUrl(values.website.trim())) {
      nextErrors.website = copy.validation.invalidWebsite
    }

    if (values.foundedYear.trim()) {
      const year = Number(values.foundedYear.trim())
      const maxYear = new Date().getFullYear() + 1
      if (!Number.isInteger(year) || year < 1800 || year > maxYear) {
        nextErrors.foundedYear = copy.validation.invalidFoundedYear
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors)
      return
    }

    setFormError('')
    updateMutation.mutate(values)
  }

  const handleReset = () => {
    const currentCompany = companyQuery.data
    if (!currentCompany) return
    setValues(toFormValues(currentCompany))
    setLogoUrl(currentCompany.logoUrl ?? '')
    setLogoFile(null)
    setFieldErrors({})
    setFormError('')
  }

  if (companyQuery.isLoading) {
    return (
      <div className="rc-page">
        <div className="rc-state-card" role="status">
          <p>{copy.loading}</p>
        </div>
      </div>
    )
  }

  if (companyQuery.isError || !company) {
    return (
      <div className="rc-page">
        <div className="rc-state-card is-error" role="alert">
          <p>{copy.loadError}</p>
          <button
            className="rc-btn rc-btn--primary"
            onClick={() => void companyQuery.refetch()}
            type="button"
          >
            {copy.retryLabel}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="rc-page">
      <header className="rc-hero">
        <div className="rc-hero__copy">
          <p className="rc-hero__kicker">{copy.kicker}</p>
          <div className="rc-hero__title-row">
            <h1>{company.name}</h1>
            <span
              className={`rc-status-badge rc-status-badge--${company.status.toLowerCase()}`}
            >
              {statusLabel}
            </span>
          </div>
          <p className="rc-hero__subtitle">{copy.subtitle}</p>
        </div>

        <div className="rc-hero__actions">
          <button
            className="rc-btn rc-btn--ghost"
            onClick={() => setIsReviewOpen(true)}
            type="button"
          >
            {copy.actions.openReview}
          </button>
          <button
            className="rc-btn rc-btn--secondary"
            disabled={updateMutation.isPending}
            onClick={handleReset}
            type="button"
          >
            {copy.actions.reset}
          </button>
          <button
            className="rc-btn rc-btn--primary"
            disabled={updateMutation.isPending}
            form="recruiter-company-form"
            type="submit"
          >
            {updateMutation.isPending ? copy.actions.saving : copy.actions.save}
          </button>
        </div>
      </header>

      <div className="rc-layout">
        <form
          className="rc-form"
          id="recruiter-company-form"
          noValidate
          onSubmit={handleSubmit}
        >
          {formError ? (
            <div className="rc-alert rc-alert--error" role="alert">
              {formError}
            </div>
          ) : null}

          {/* Nhóm 1: Logo & Thông tin nhanh (hiển thị ở Header + Card 1 bên ứng viên) */}
          <section className="rc-card">
            <div className="rc-card__header">
              <h2>{copy.sections.factsTitle}</h2>
              <p>{copy.sections.factsSubtitle}</p>
            </div>

            <div className="rc-logo-uploader">
              <CompanyLogoMark
                className="rc-logo-uploader__preview"
                src={effectiveLogoUrl ?? ''}
                alt={company.name}
                fallbackText={getCompanyInitials(company.name)}
                tone="coral"
              />
              <div className="rc-logo-uploader__meta">
                <strong>{copy.fields.logoLabel}</strong>
                <span>{copy.fields.logoHint}</span>
                <div className="rc-media-actions">
                  <input
                    accept="image/jpeg,image/png,image/webp"
                    hidden
                    onChange={(event) => handleSelectLogo(event.target.files?.[0])}
                    ref={logoInputRef}
                    type="file"
                  />
                  <button
                    className="rc-btn rc-btn--secondary rc-btn--sm"
                    onClick={() => logoInputRef.current?.click()}
                    type="button"
                  >
                    {effectiveLogoUrl
                      ? copy.actions.changeLogo
                      : copy.actions.uploadLogo}
                  </button>
                  {effectiveLogoUrl ? (
                    <button
                      className="rc-btn rc-btn--ghost rc-btn--sm"
                      onClick={() => {
                        setLogoFile(null)
                        setLogoUrl('')
                      }}
                      type="button"
                    >
                      {copy.actions.removeImage}
                    </button>
                  ) : null}
                </div>
                {fieldErrors.logoUrl ? (
                  <p className="rc-field__error">{fieldErrors.logoUrl}</p>
                ) : null}
              </div>
            </div>

            <div className="rc-grid">
              <label className="rc-field">
                <span>{copy.fields.foundedYearLabel}</span>
                <input
                  inputMode="numeric"
                  max={new Date().getFullYear() + 1}
                  min={1800}
                  onChange={(event) =>
                    handleFieldChange('foundedYear', event.target.value)
                  }
                  placeholder={copy.fields.foundedYearPlaceholder}
                  type="number"
                  value={values.foundedYear}
                />
                {fieldErrors.foundedYear ? (
                  <small className="rc-field__error">{fieldErrors.foundedYear}</small>
                ) : null}
              </label>

              <label className="rc-field">
                <span>{copy.fields.sizeLabel}</span>
                <input
                  onChange={(event) => handleFieldChange('size', event.target.value)}
                  placeholder={copy.fields.sizePlaceholder}
                  type="text"
                  value={values.size}
                />
              </label>

              <label className="rc-field">
                <span>{copy.fields.industryLabel}</span>
                <input
                  onChange={(event) => handleFieldChange('industry', event.target.value)}
                  placeholder={copy.fields.industryPlaceholder}
                  type="text"
                  value={values.industry}
                />
              </label>

              <label className="rc-field">
                <span>{copy.fields.addressLabel}</span>
                <input
                  onChange={(event) => handleFieldChange('address', event.target.value)}
                  placeholder={copy.fields.addressPlaceholder}
                  type="text"
                  value={values.address}
                />
              </label>

              <label className="rc-field rc-field--full">
                <span>{copy.fields.websiteLabel}</span>
                <input
                  onChange={(event) => handleFieldChange('website', event.target.value)}
                  placeholder={copy.fields.websitePlaceholder}
                  type="url"
                  value={values.website}
                />
                {fieldErrors.website ? (
                  <small className="rc-field__error">{fieldErrors.website}</small>
                ) : null}
              </label>
            </div>
          </section>

          {/* Nhóm 2: Giới thiệu, Sứ mệnh & Môi trường làm việc */}
          <section className="rc-card">
            <div className="rc-card__header">
              <h2>{copy.sections.storyTitle}</h2>
              <p>{copy.sections.storySubtitle}</p>
            </div>

            <label className="rc-field">
              <span>{copy.fields.descriptionLabel}</span>
              <textarea
                onChange={(event) =>
                  handleFieldChange('description', event.target.value)
                }
                placeholder={copy.fields.descriptionPlaceholder}
                rows={4}
                value={values.description}
              />
            </label>

            <div className="rc-grid">
              <label className="rc-field">
                <span>{copy.fields.missionLabel}</span>
                <textarea
                  onChange={(event) => handleFieldChange('mission', event.target.value)}
                  placeholder={copy.fields.missionPlaceholder}
                  rows={4}
                  value={values.mission}
                />
              </label>

              <label className="rc-field">
                <span>{copy.fields.cultureLabel}</span>
                <textarea
                  onChange={(event) => handleFieldChange('culture', event.target.value)}
                  placeholder={copy.fields.culturePlaceholder}
                  rows={4}
                  value={values.culture}
                />
              </label>
            </div>
          </section>

          {/* Nhóm 3: Giá trị đội ngũ & Phúc lợi nổi bật */}
          <section className="rc-card">
            <div className="rc-card__header">
              <h2>{copy.sections.highlightsTitle}</h2>
              <p>{copy.sections.highlightsSubtitle}</p>
            </div>

            <div className="rc-grid">
              <label className="rc-field">
                <span>{copy.fields.valuesLabel}</span>
                <textarea
                  onChange={(event) =>
                    handleFieldChange('valuesText', event.target.value)
                  }
                  placeholder={copy.fields.valuesPlaceholder}
                  rows={5}
                  value={values.valuesText}
                />
                <small>{copy.fields.lineHint}</small>
              </label>

              <label className="rc-field">
                <span>{copy.fields.perksLabel}</span>
                <textarea
                  onChange={(event) =>
                    handleFieldChange('perksText', event.target.value)
                  }
                  placeholder={copy.fields.perksPlaceholder}
                  rows={5}
                  value={values.perksText}
                />
                <small>{copy.fields.lineHint}</small>
              </label>
            </div>
          </section>
        </form>

        {/* Cột Xem trước bên phải — dùng chung CompanyProfilePreview */}
        <aside className="rc-preview">
          <div className="rc-card rc-preview__container">
            <div className="rc-preview__header">
              <div>
                <p className="rc-preview__kicker">{copy.preview.kicker}</p>
                <h3>{copy.preview.title}</h3>
              </div>
              <button
                className="rc-btn rc-btn--ghost rc-btn--sm"
                onClick={() => setIsReviewOpen(true)}
                type="button"
              >
                {copy.actions.openReview}
              </button>
            </div>

            <CompanyProfilePreview
              compact
              data={previewData}
              labels={copy.review}
            />
          </div>
        </aside>
      </div>

      {/* Modal Xem trước đầy đủ đúng kích thước trang công ty bên ứng viên */}
      {isReviewOpen ? (
        <div
          aria-labelledby="rc-review-modal-title"
          aria-modal="true"
          className="rc-modal-backdrop"
          onClick={() => setIsReviewOpen(false)}
          role="dialog"
        >
          <div className="rc-modal" onClick={(event) => event.stopPropagation()}>
            <div className="rc-modal__header">
              <div>
                <p className="rc-preview__kicker">{copy.review.kicker}</p>
                <h2 id="rc-review-modal-title">{copy.review.title}</h2>
                <p className="rc-modal__subtitle">{copy.review.description}</p>
              </div>
              <button
                aria-label={copy.review.closeLabel}
                className="rc-btn rc-btn--secondary rc-btn--sm"
                onClick={() => setIsReviewOpen(false)}
                type="button"
              >
                {copy.review.closeLabel}
              </button>
            </div>

            <div className="rc-modal__body">
              <CompanyProfilePreview data={previewData} labels={copy.review} />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}