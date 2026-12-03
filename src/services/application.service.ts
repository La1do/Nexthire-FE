import { apiClient } from '../lib/api'
import type {
  ApplicationCvDownloadResponse,
  ApplicationResponse,
  CandidateApplicationListResponse,
  CandidateApplicationQuery,
  CreateApplicationPayload,
  RecruiterCandidateDetailResponse,
  RecruiterCandidateListResponse,
  RecruiterCandidateQuery,
  RecruiterApplicationMatchResponse,
  RecruiterApplicationListResponse,
  RecruiterApplicationQuery,
  UpdateRecruiterApplicationStatusPayload,
} from '../types/application.types'
import type { Envelope } from '../types/job.types'

export const applicationService = {
  async apply(payload: CreateApplicationPayload) {
    const response = await apiClient.post<Envelope<ApplicationResponse>>('/applications', {
      parse: false,
      ...payload,
    })
    return response.data.data
  },
  async getMyApplications(params?: CandidateApplicationQuery) {
    const response = await apiClient.get<CandidateApplicationListResponse>('/applications/me', { params })
    return response.data
  },
  async getMyApplication(id: string) {
    const response = await apiClient.get<Envelope<ApplicationResponse>>(`/applications/me/${id}`)
    return response.data.data
  },
  async getMyApplicationCv(id: string) {
    const response = await apiClient.get<Envelope<ApplicationCvDownloadResponse>>(`/applications/me/${id}/cv`)
    return response.data.data
  },
  async getRecruiterApplications(params?: RecruiterApplicationQuery, signal?: AbortSignal) {
    const response = await apiClient.get<RecruiterApplicationListResponse>('/recruiter/applications', { params, signal })
    return response.data
  },
  async getRecruiterCandidates(params?: RecruiterCandidateQuery) {
    const response = await apiClient.get<RecruiterCandidateListResponse>('/recruiter/candidates', { params })
    return response.data
  },
  async getRecruiterCandidate(id: string) {
    const response = await apiClient.get<Envelope<RecruiterCandidateDetailResponse>>(`/recruiter/candidates/${id}`)
    return response.data.data
  },
  async getRecruiterApplication(id: string, signal?: AbortSignal) {
    const response = await apiClient.get<Envelope<ApplicationResponse>>(`/recruiter/applications/${id}`, { signal })
    return response.data.data
  },
  async getRecruiterApplicationMatchingStatus(id: string, signal?: AbortSignal): Promise<unknown> {
    const response = await apiClient.get<unknown>(`/recruiter/applications/${encodeURIComponent(id)}/matching-status`, { signal })
    return response.data
  },
  async getRecruiterApplicationRankingScore(id: string, signal?: AbortSignal): Promise<unknown> {
    const response = await apiClient.get<unknown>(`/recruiter/applications/${encodeURIComponent(id)}/ranking-score`, { signal })
    return response.data
  },
  async getRecruiterJobApplicationRankings(jobId: string, signal?: AbortSignal): Promise<unknown> {
    const response = await apiClient.get<unknown>(`/recruiter/jobs/${encodeURIComponent(jobId)}/application-rankings`, { signal })
    return response.data
  },
  async getRecruiterApplicationMatchingEvidence(id: string, signal?: AbortSignal): Promise<unknown> {
    const response = await apiClient.get<unknown>(`/recruiter/applications/${encodeURIComponent(id)}/matching-evidence`, { signal })
    return response.data
  },
  async getRecruiterApplicationCv(id: string) {
    const response = await apiClient.get<Envelope<ApplicationCvDownloadResponse>>(`/recruiter/applications/${id}/cv`)
    return response.data.data
  },
  async requestRecruiterApplicationMatching(id: string, signal?: AbortSignal) {
    const response = await apiClient.post<Envelope<RecruiterApplicationMatchResponse>>(
      `/recruiter/applications/${encodeURIComponent(id)}/matching-requests`,
      undefined,
      { signal },
    )
    return response.data.data
  },
  async updateRecruiterApplicationStatus(id: string, payload: UpdateRecruiterApplicationStatusPayload) {
    const response = await apiClient.patch<Envelope<ApplicationResponse>>(
      `/recruiter/applications/${id}/status`,
      payload,
    )
    return response.data.data
  },
  async summarizeRecruiterApplicationEvidence(
    id: string,
    payload: { locale: 'vi' | 'en' | 'ja'; forceRefresh?: boolean },
    signal?: AbortSignal,
  ) {
    const response = await apiClient.post<Envelope<import('../types/ai-summary.types').HrEvidenceSummary>>(
      `/recruiter/applications/${id}/ai-summary`,
      payload,
      { signal, timeout: 50_000 },
    )
    return response.data.data
  },
  async syncRecruiterJobMatching(jobId: string, signal?: AbortSignal) {
    const response = await apiClient.post<Envelope<{ triggeredApplicationIds: string[]; totalActive: number }>>(
      `/recruiter/jobs/${jobId}/sync-matching`,
      undefined,
      { signal, timeout: 25_000 },
    )
    return response.data.data
  },
}
