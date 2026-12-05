import { useMemo } from 'react'
import { useTranslations } from '../../i18n'
import { useSavedJobsHydrate } from '../../hooks/useSavedJobsHydrate'
import { ApplicationTrackerBand } from './components/ApplicationTrackerBand'
import { ArticleGrid } from './components/ArticleGrid'
import { CvBuilderBanner } from './components/CvBuilderBanner'
import { CvTemplatesShowcase } from './components/CvTemplatesShowcase'
import { HeroPanel } from './components/HeroPanel'
import { HomeFaqSection } from './components/HomeFaqSection'
import { JobSections } from './components/JobSections'
import { PlatformFeaturesSection } from './components/PlatformFeaturesSection'
import { PromoBanner } from './components/PromoBanner'
import { TopCompaniesSection } from './components/TopCompaniesSection'
import { useHomeData } from './hooks/useHomeData'
import { useHomeReveal } from './hooks/useHomeReveal'
import './home.css'

export function HomePage() {
  const { pages } = useTranslations()
  const home = pages.home
  const states = home.states
  const data = useHomeData()
  const homeRef = useHomeReveal()

  const homeJobIds = useMemo(
    () => data.jobs.data.map((job) => job.id),
    [data.jobs.data],
  )

  const heroBanner = useMemo(
    () => home.promoBanners.find((banner) => banner.id === 'talent-network'),
    [home.promoBanners],
  )

  const liveLocationOptions = useMemo(() => {
    const seen = new Set<string>()
    for (const job of data.jobs.data) {
      const value = job.location.trim()
      if (value) {
        seen.add(value)
      }
    }
    return Array.from(seen)
  }, [data.jobs.data])

  useSavedJobsHydrate(homeJobIds)

  return (
    <div className="home-page" ref={homeRef}>
      <HeroPanel content={home.hero} locationOptions={liveLocationOptions} stats={data.stats.data} />
      <PromoBanner content={heroBanner} />
      <JobSections
        content={home.jobs}
        error={data.jobs.error}
        jobs={data.jobs.data}
        loading={data.jobs.loading}
        states={states}
      />
      <TopCompaniesSection
        companies={data.companies.data}
        content={home.topCompanies}
        error={data.companies.error}
        loading={data.companies.loading}
        states={states}
      />
      <CvBuilderBanner content={home.cvBanner} />
      <PlatformFeaturesSection content={home.features} />
      <ApplicationTrackerBand content={home.applicationTracker} />
      <CvTemplatesShowcase content={home.cvTemplatesShowcase} />
      <ArticleGrid content={home.articles} />
      <HomeFaqSection faq={home.faq} newsletter={home.newsletter} />
    </div>
  )
}

export default HomePage
