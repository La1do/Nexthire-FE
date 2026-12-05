import { useApplicationDetailCopy } from './applicationDetailCopy'
import { useEffect } from 'react'
import { ArrowDown, ArrowUp, Check, Eye, HelpCircle, Keyboard, UserCheck, UserX, X } from 'lucide-react'

type ApplicationKeyboardShortcutsModalProps = {
  isOpen: boolean
  onClose: () => void
}

type ShortcutRow = {
  description: string
  keys: string[]
  icon: typeof Keyboard
  category?: string
}

export function ApplicationKeyboardShortcutsModal({
  isOpen,
  onClose,
}: ApplicationKeyboardShortcutsModalProps) {
  const text = useApplicationDetailCopy()
  useEffect(() => {
    if (!isOpen) return

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.stopPropagation()
        onClose()
      }
    }

    document.addEventListener('keydown', handleKeyDown, true)
    return () => document.removeEventListener('keydown', handleKeyDown, true)
  }, [isOpen, onClose])

  const SHORTCUTS: ReadonlyArray<ShortcutRow> = [
    {
      category: text.candidateNavigation,
      description: text.nextInList,
      keys: ['J', '↓'],
      icon: ArrowDown,
    },
    {
      category: text.candidateNavigation,
      description: text.previousInList,
      keys: ['K', '↑'],
      icon: ArrowUp,
    },
    {
      category: text.candidateNavigation,
      description: text.toggleSplit,
      keys: ['V'],
      icon: Eye,
    },
    {
      category: text.candidateNavigation,
      description: text.closeDrawerOrDialog,
      keys: ['Esc'],
      icon: X,
    },
    {
      category: text.hiringDecision,
      description: text.openOffer,
      keys: ['O'],
      icon: UserCheck,
    },
    {
      category: text.hiringDecision,
      description: text.openReject,
      keys: ['R'],
      icon: UserX,
    },
    {
      category: text.helpCategory,
      description: text.toggleGuide,
      keys: ['?'],
      icon: HelpCircle,
    },
  ]

  if (!isOpen) return null

  return (
    <div
      aria-labelledby="recruiter-shortcuts-modal-title"
      aria-modal="true"
      className="recruiter-shortcuts-modal-backdrop"
      onClick={onClose}
      role="dialog"
    >
      <div
        className="recruiter-shortcuts-modal-panel"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="recruiter-shortcuts-modal-header">
          <div className="recruiter-shortcuts-modal-header__title">
            <span className="recruiter-shortcuts-modal-header__icon">
              <Keyboard size={20} />
            </span>
            <div>
              <h2 id="recruiter-shortcuts-modal-title">{text.hotkeysTitle}</h2>
              <p>{text.hotkeysDescription}</p>
            </div>
          </div>
          <button
            aria-label={text.closeShortcuts}
            className="recruiter-shortcuts-modal-close"
            onClick={onClose}
            type="button"
          >
            <X size={18} />
          </button>
        </header>

        <div className="recruiter-shortcuts-modal-body">
          <div className="recruiter-shortcuts-list">
            {SHORTCUTS.map((item, index) => {
              const Icon = item.icon
              const showCategory =
                index === 0 || item.category !== SHORTCUTS[index - 1].category

              return (
                <div key={item.description} className="recruiter-shortcut-item-wrapper">
                  {showCategory && (
                    <h3 className="recruiter-shortcut-category-title">{item.category}</h3>
                  )}
                  <div className="recruiter-shortcut-row">
                    <div className="recruiter-shortcut-row__info">
                      <span className="recruiter-shortcut-row__icon">
                        <Icon size={16} />
                      </span>
                      <span className="recruiter-shortcut-row__description">
                        {item.description}
                      </span>
                    </div>
                    <div className="recruiter-shortcut-row__keys">
                      {item.keys.map((key, keyIndex) => (
                        <span key={key} className="recruiter-shortcut-key-group">
                          {keyIndex > 0 && <span className="recruiter-shortcut-key-or">{text.shortcutOr}</span>}
                          <kbd className="recruiter-shortcut-kbd">{key}</kbd>
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>

          <aside className="recruiter-shortcuts-modal-tip">
            <span className="recruiter-shortcuts-modal-tip__badge">
              <Check size={14} />{' '}{text.shortcutTip}
            </span>
            <p>
              {text.shortcutTipBody}
            </p>
          </aside>
        </div>

        <footer className="recruiter-shortcuts-modal-footer">
          <button
            className="recruiter-shortcuts-modal-action"
            onClick={onClose}
            type="button"
          >
            {text.understood}
          </button>
        </footer>
      </div>
    </div>
  )
}
