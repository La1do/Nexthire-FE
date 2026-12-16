import { ArrowRight, Search } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTranslations } from '../../../i18n'
import { splitAlternativeKeywords } from '../../SearchPage/utils/alternativeKeywords'
import { emptySearchParams, serializeSearchParams } from '../../SearchPage/utils/searchParams'
import type { JobDetailOverviewData } from '../types'

type JobDetailOverviewProps = {
  data?: JobDetailOverviewData
  jobTitle?: string
  categoryId?: string | null
  readOnly?: boolean
}

export function JobDetailOverview({
  data,
  jobTitle,
  categoryId,
  readOnly = false,
}: JobDetailOverviewProps) {
  const { pages } = useTranslations()

  if (!data) return null

  const specialties = splitAlternativeKeywords(data.specialties?.join('|') ?? '')
  const keyword = specialties.length ? specialties.join(' | ') : (jobTitle ?? '').trim().slice(0, 200)
  const qs = serializeSearchParams({
    ...emptySearchParams,
    keyword,
    keywordMatch: specialties.length ? 'any' : undefined,
    category: keyword ? '' : categoryId || '',
  })

  return (
    <section className="job-detail-card job-detail-overview">
      <header className="job-detail-card__header job-detail-overview__header">
        <h2 className="job-detail-card__title">{pages.jobDetail.overviewTitle}</h2>
        {!readOnly && (
          <Link className="job-detail-overview__similar-link" to={qs ? `/search?${qs}` : '/search'}>
            <Search aria-hidden="true" size={16} />
            <span>{pages.jobDetail.findSimilarJobs}</span>
            <ArrowRight aria-hidden="true" size={16} />
          </Link>
        )}
      </header>

      <div className="job-detail-overview__body">
        {data.requirements && data.requirements.length > 0 && (
          <div className="job-detail-overview__row">
            <span className="job-detail-overview__label">Yêu cầu:</span>
            <div className="job-detail-overview__tags">
              {data.requirements.map((item, idx) => (
                <span key={idx} className="job-detail-overview__tag">
                  {item}
                </span>
              ))}
            </div>
          </div>
        )}

        {data.benefits && data.benefits.length > 0 && (
          <div className="job-detail-overview__row">
            <span className="job-detail-overview__label">Quyền lợi:</span>
            <div className="job-detail-overview__tags">
              {data.benefits.map((item, idx) => (
                <span key={idx} className="job-detail-overview__tag">
                  {item}
                </span>
              ))}
            </div>
          </div>
        )}

        {data.benefitsRow2 && data.benefitsRow2.length > 0 && (
          <div className="job-detail-overview__row">
            <span className="job-detail-overview__label">Quyền lợi:</span>
            <div className="job-detail-overview__tags">
              {data.benefitsRow2.map((item, idx) => (
                <span key={idx} className="job-detail-overview__tag">
                  {item}
                </span>
              ))}
            </div>
          </div>
        )}

        {data.specialties && data.specialties.length > 0 && (
          <div className="job-detail-overview__row">
            <span className="job-detail-overview__label">Chuyên môn:</span>
            <div className="job-detail-overview__tags">
              {data.specialties.map((item, idx) => (
                <span key={idx} className="job-detail-overview__tag">
                  {item}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  )
}