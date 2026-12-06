// API types for public job/category endpoints. See BE api-docs/job-service.md.

export type JobType = 'FULL_TIME' | 'PART_TIME' | 'CONTRACT' | 'INTERNSHIP' | 'FREELANCE'
export type JobWorkingType = 'ONSITE' | 'REMOTE' | 'HYBRID'
export type JobExperienceLevel = 'INTERN' | 'FRESHER' | 'JUNIOR' | 'MIDDLE' | 'SENIOR' | 'LEAD'
export type JobStatus =
  | 'DRAFT'
  | 'PENDING_REVIEW'
  | 'NEEDS_REVIEW'
  | 'SHOULD_REJECT'
  | 'PUBLISHED'
  | 'UNPUBLISHED'
  | 'REJECTED'
  | 'CLOSED'
  | 'EXPIRED'
export type JobModerationDecision = 'PENDING_REVIEW' | 'NEEDS_REVIEW' | 'SHOULD_REJECT'
export type JobModerationRiskLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'
export type JobRevisionStatus =
  | 'DRAFT'
  | 'PENDING_REVIEW'
  | 'NEEDS_REVIEW'
  | 'SHOULD_REJECT'
  | 'APPROVED'
  | 'REJECTED'
  | 'CANCELLED'

export type ApiMeta = {
  page: number
  limit: number
  total: number
  totalPages: number
}

export type Envelope<TData> = {
  success: true
  data: TData
}

export type ListEnvelope<TItem> = {
  success: true
  data: TItem[]
  meta: ApiMeta
}

// GET /api/v1/jobs — list item for job cards. No description/requirements here.
export type PublicJobListItem = {
  id: string
  title: string
  companyId: string
  companyName: string | null
  companyLogoUrl: string | null
  companyLogoDocumentId: string | null
  skills: string[]
  categoryId: string | null
  employmentType: JobType
  workingType: JobWorkingType
  experienceLevel: JobExperienceLevel
  location: string
  salaryMin: number | null
  salaryMax: number | null
  salaryCurrency: string
  isSalaryVisible: boolean
  deadline: string | null
  publishedAt: string | null
}

// GET /api/v1/jobs/:id — full public detail. List item plus long-form fields.
export type PublicJobDetail = PublicJobListItem & {
  description: string
  requirements: string
  benefits: string | null
  numberOfOpenings: number | null
  createdAt: string
  updatedAt: string
}

// GET /api/v1/jobs/featured-companies
export type PublicFeaturedCompany = {
  companyId: string
  companyName: string | null
  companyLogoUrl: string | null
  companyLogoDocumentId: string | null
  activeJobCount: number
  latestPublishedAt: string | null
}

// GET /api/v1/jobs/home/stats
export type PublicHomeStats = {
  publishedJobCount: number
  activeCompanyCount: number
  categoryCount: number
}

// GET /api/v1/categories
export type PublicCategory = {
  id: string
  name: string
  slug: string
  description: string | null
  activeJobCount: number
}

export type JobListQuery = {
  page?: number
  limit?: number
  q?: string
  skills?: string
  location?: string | null
  employmentType?: JobType | null
  workingType?: JobWorkingType | null
  experienceLevel?: JobExperienceLevel | null
  categoryId?: string
  salaryMin?: number
  salaryMax?: number
  salaryCurrency?: string
  sort?: 'relevance' | 'latest' | 'deadline_asc' | 'salary_desc' | 'salary_asc'
}

export type RecruiterJobResponse = Omit<
  PublicJobDetail,
  | 'description'
  | 'requirements'
  | 'employmentType'
  | 'workingType'
  | 'experienceLevel'
  | 'location'
> & {
  description: string | null
  requirements: string | null
  employmentType: JobType | null
  workingType: JobWorkingType | null
  experienceLevel: JobExperienceLevel | null
  location: string | null
  status: JobStatus
  version: number
  applicationCount: number
  closedAt: string | null
  reviewedAt: string | null
  reviewReason: string | null
  review?: {
    message: string | null
    reason: string | null
    reviewedAt: string | null
    status: string
  } | null
  unpublishedAt: string | null
  unpublishReason: string | null
  moderation: {
    riskScore: number | null
    riskLevel: JobModerationRiskLevel | null
    decision: JobModerationDecision | null
    reasons: string[]
    matchedRules: string[]
  }
}

export type RecruiterJobListQuery = JobListQuery & {
  status?: JobStatus
}

export type RecruiterJobStatusCounts = Record<JobStatus, number>

export type JobActionReasonPayload = {
  reason?: string | null
}

export type DeleteRecruiterJobResponse = {
  deleted: boolean
}

export type RecruiterJobRevisionResponse = Omit<RecruiterJobResponse, 'id' | 'status'> & {
  id: string
  jobId: string
  changeSummary: string | null
  status: JobRevisionStatus
}

export type CreateRecruiterJobPayload = {
  title: string
  description?: string | null
  requirements?: string | null
  skills?: string[]
  benefits?: string | null
  categoryId?: string | null
  employmentType?: JobType | null
  workingType?: JobWorkingType | null
  experienceLevel?: JobExperienceLevel | null
  location?: string | null
  salaryMin?: number | null
  salaryMax?: number | null
  salaryCurrency?: string
  isSalaryVisible?: boolean
  deadline?: string | null
  numberOfOpenings?: number | null
}

export type UpdateRecruiterJobPayload = Partial<CreateRecruiterJobPayload>

// ---------------------------------------------------------------------------
// Company RBAC (A0 contract): internal JD approval workflow.
// `JobStatus` (platform moderation) is intentionally NOT modified, because it is
// used as a Record key in several places. The internal workflow adds two statuses:
//   Draft               → 'DRAFT'
//   Pending approval    → 'PENDING_APPROVAL' (Staff submitted, waiting for a Manager)
//   Returned to Staff   → 'RETURNED' (Manager sent it back; reason in `returnReason`).
//                         Staff edits and resubmits → 'PENDING_APPROVAL' again.
//   Approved/Published  → 'PUBLISHED'
// 'REJECTED' is ONLY the platform moderation rejection (reason in `reviewReason`).
// ---------------------------------------------------------------------------

export type CompanyJobInternalStatus = 'PENDING_APPROVAL' | 'RETURNED'

/**
 * Platform JobStatus plus the company-internal approval statuses.
 * TODO(BE): the backend must add 'PENDING_APPROVAL' and 'RETURNED' (+ `returnReason`) to the job status contract.
 */
export type CompanyJobStatus = JobStatus | CompanyJobInternalStatus

/** Recruiter job as seen inside a company workspace (extends RecruiterJobResponse). */
export type Job = Omit<RecruiterJobResponse, 'status'> & {
  status: CompanyJobStatus
  /** Member (auth user id) responsible for this JD; null = unassigned. */
  assigneeId: string | null
  /** Why a Manager returned the JD to Staff (status 'RETURNED'). Platform rejection reason stays in `reviewReason`. */
  returnReason?: string | null
}

export type CompanyJobListQuery = Omit<RecruiterJobListQuery, 'status'> & {
  status?: CompanyJobStatus
}
