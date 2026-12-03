export interface Ai2FeatureSummary {
  evidenceCoveredCount: number
  requirementTotalCount: number
  meanSimilarityScore: number | null
  minSimilarityScore: number | null
  knownExperienceMonths: number | null
  timelineIncomplete: boolean
}

export interface HrEvidenceSummaryPoint {
  text: string
  requirementIds: string[]
}

export interface HrEvidenceInterviewQuestion {
  question: string
  focus: string
  requirementId: string | null
}

export interface HrEvidenceSummary {
  schemaVersion: 'hr-evidence-summary-v1'
  resultId: string
  locale: 'vi' | 'en' | 'ja'
  provider: string
  model: string
  generatedAt: string
  cached?: boolean
  summary: string
  strengths: HrEvidenceSummaryPoint[]
  gapsToVerify: HrEvidenceSummaryPoint[]
  interviewQuestions: HrEvidenceInterviewQuestion[]
  groundingNote: string
}
