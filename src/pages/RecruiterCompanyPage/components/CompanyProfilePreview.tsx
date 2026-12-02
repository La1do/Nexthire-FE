import { CompanyLogoMark } from '../../_components'
import type { RecruiterCompanyTranslations } from '../../../i18n/types'

export type CompanyPreviewData = {
  name: string
  logoUrl?: string | null
  statusLabel: string
  isApproved: boolean
  description: string
  foundedYear: string
  size: string
  industry: string
  address: string
  website: string
  mission: string
  culture: string
  values: string[]
  perks: string[]
}

type CompanyProfilePreviewProps = {
  data: CompanyPreviewData
  labels: RecruiterCompanyTranslations['review']
  compact?: boolean
}

function formatWebsiteHost(url: string) {
  return url.replace(/^https?:\/\//i, '').replace(/\/$/, '')
}

function getCompanyInitials(name: string) {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  return ((parts[0]?.[0] ?? 'N') + (parts[1]?.[0] ?? parts[0]?.[1] ?? 'H')).toUpperCase()
}

export function CompanyProfilePreview({
  data,
  labels,
  compact = false,
}: CompanyProfilePreviewProps) {
  const cleanWebsite = data.website.trim()
  const cleanAddress = data.address.trim()

  return (
    <div className={`rc-candidate-preview ${compact ? 'is-compact' : ''}`}>
      {/* 1. Header Card: Logo + Tên công ty + Badge xác thực + Địa chỉ & Website */}
      <section className="rc-cp-card rc-cp-hero">
        <div className="rc-cp-hero__identity">
          <CompanyLogoMark
            className="rc-cp-hero__logo"
            src={data.logoUrl ?? ''}
            alt={data.name}
            fallbackText={getCompanyInitials(data.name)}
            tone="coral"
          />
          <div className="rc-cp-hero__info">
            <div className="rc-cp-hero__title-row">
              <h3>{data.name}</h3>
              <span
                className={`rc-cp-verified-badge ${
                  data.isApproved ? 'is-approved' : 'is-pending'
                }`}
              >
                {data.statusLabel}
              </span>
            </div>
            <div className="rc-cp-hero__meta">
              <span>{cleanAddress || labels.addressFallback}</span>
              {cleanWebsite ? (
                <>
                  <span aria-hidden="true">•</span>
                  <span className="rc-cp-link">{formatWebsiteHost(cleanWebsite)}</span>
                </>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      {/* 2. Giới thiệu công ty + Lưới 5 thông tin nhanh */}
      <section className="rc-cp-card rc-cp-overview">
        <div className="rc-cp-overview__about">
          <h4>{labels.aboutLabel}</h4>
          <p>{data.description.trim() || labels.emptyDescription}</p>
        </div>

        <dl className="rc-cp-facts" aria-label={labels.factsLabel}>
          <div className="rc-cp-facts__item">
            <dt>{labels.foundedYearLabel}</dt>
            <dd>{data.foundedYear.trim() || labels.foundedYearFallback}</dd>
          </div>
          <div className="rc-cp-facts__item">
            <dt>{labels.sizeLabel}</dt>
            <dd>{data.size.trim() || labels.sizeFallback}</dd>
          </div>
          <div className="rc-cp-facts__item">
            <dt>{labels.industryLabel}</dt>
            <dd>{data.industry.trim() || labels.industryFallback}</dd>
          </div>
          <div className="rc-cp-facts__item">
            <dt>{labels.addressLabel}</dt>
            <dd>{cleanAddress || labels.addressFallback}</dd>
          </div>
          <div className="rc-cp-facts__item">
            <dt>{labels.websiteLabel}</dt>
            <dd className={cleanWebsite ? 'rc-cp-link' : undefined}>
              {cleanWebsite ? formatWebsiteHost(cleanWebsite) : labels.websiteFallback}
            </dd>
          </div>
        </dl>
      </section>

      {/* 3. Sứ mệnh (Điều đang xây dựng) & Văn hóa (Môi trường làm việc) */}
      <div className="rc-cp-two-col">
        <section className="rc-cp-card">
          <h4>{labels.missionLabel}</h4>
          <p>{data.mission.trim() || labels.emptyMission}</p>
        </section>

        <section className="rc-cp-card">
          <h4>{labels.cultureLabel}</h4>
          <p>{data.culture.trim() || labels.emptyCulture}</p>
        </section>
      </div>

      {/* 4. Giá trị đội ngũ (Pills) & Phúc lợi nổi bật (Checkmark list) */}
      <div className="rc-cp-two-col">
        <section className="rc-cp-card">
          <h4>{labels.valuesLabel}</h4>
          {data.values.length > 0 ? (
            <ul className="rc-cp-pills">
              {data.values.map((item) => (
                <li className="rc-cp-pill" key={item}>
                  {item}
                </li>
              ))}
            </ul>
          ) : (
            <p className="rc-cp-empty">{labels.emptyValues}</p>
          )}
        </section>

        <section className="rc-cp-card">
          <h4>{labels.perksLabel}</h4>
          {data.perks.length > 0 ? (
            <ul className="rc-cp-perks">
              {data.perks.map((item) => (
                <li className="rc-cp-perk-item" key={item}>
                  <span aria-hidden="true" className="rc-cp-perk-check">
                    ✓
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rc-cp-empty">{labels.emptyPerks}</p>
          )}
        </section>
      </div>
    </div>
  )
}