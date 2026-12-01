import type { PropsWithChildren } from 'react'
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth, useToast } from '../context'
import { useLocale, useTranslations } from '../i18n'
import type { Locale } from '../i18n'
import { BrandMark, ConfirmModal, LanguageSwitch } from '../pages/_components'
import { AdminProfileMenu } from './components/AdminProfileMenu'
import '../pages/_components/admin/admin-shared.css'
import './ai-management-layout.css'

const backToAdminLabelByLocale: Record<Locale, string> = {
  vi: 'Quay lại trang quản trị',
  en: 'Back to admin',
  ja: '管理画面に戻る',
}

function ArrowLeftIcon() {
  return (
    <svg aria-hidden="true" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24">
      <path d="M19 12H5" />
      <path d="m12 19-7-7 7-7" />
    </svg>
  )
}

export function AiManagementLayout({ children }: PropsWithChildren) {
  const { locale } = useLocale()
  const { common, pages } = useTranslations()
  const { logout, user } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [profileOpen, setProfileOpen] = useState(false)
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false)

  useEffect(() => {
    if (!profileOpen) {
      return
    }

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setProfileOpen(false)
      }
    }

    const closeOnOutside = (event: MouseEvent) => {
      if (!(event.target as HTMLElement | null)?.closest('.admin-topbar-popover-wrap')) {
        setProfileOpen(false)
      }
    }

    window.addEventListener('keydown', closeOnEscape)
    window.addEventListener('mousedown', closeOnOutside)
    return () => {
      window.removeEventListener('keydown', closeOnEscape)
      window.removeEventListener('mousedown', closeOnOutside)
    }
  }, [profileOpen])

  const handleLogout = () => {
    setLogoutConfirmOpen(false)
    void logout().then(() => {
      toast.success(common.authFeedback.logoutSuccess)
      navigate('/admin/login')
    })
  }

  return (
    <div className="ai-standalone-shell">
      <header className="ai-standalone-topbar">
        <div className="ai-standalone-topbar__inner">
          <div className="ai-standalone-topbar__identity">
            <Link className="ai-standalone-topbar__brand" to="/admin/dashboard">
              <BrandMark compact label={common.brandName} />
            </Link>
            <span aria-hidden="true" className="ai-standalone-topbar__divider" />
            <span className="ai-standalone-topbar__title">{pages.adminAiManagement.pageTitle}</span>
          </div>

          <div className="ai-standalone-topbar__actions">
            <Link className="ai-standalone-topbar__back" to="/admin/dashboard">
              <ArrowLeftIcon />
              <span>{backToAdminLabelByLocale[locale]}</span>
            </Link>
            <LanguageSwitch compact />
            <AdminProfileMenu
              content={pages.adminUsers.topbar}
              isOpen={profileOpen}
              onLogout={() => {
                setProfileOpen(false)
                setLogoutConfirmOpen(true)
              }}
              onToggle={() => setProfileOpen((open) => !open)}
              user={user}
            />
          </div>
        </div>
      </header>

      <main className="ai-standalone-main">{children}</main>

      <ConfirmModal
        cancelLabel={pages.adminSettings.logout.cancel}
        confirmLabel={pages.adminSettings.logout.confirm}
        description={pages.adminSettings.logout.description}
        isOpen={logoutConfirmOpen}
        onCancel={() => setLogoutConfirmOpen(false)}
        onConfirm={handleLogout}
        title={pages.adminSettings.logout.title}
      />
    </div>
  )
}
