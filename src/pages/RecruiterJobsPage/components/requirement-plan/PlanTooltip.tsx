import { useId, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { HelpCircle } from 'lucide-react'

type PlanTooltipProps = {
  label: string
  text: string
}

export function PlanTooltip({ label, text }: PlanTooltipProps) {
  const [open, setOpen] = useState(false)
  const tooltipId = useId()
  const shouldReduceMotion = useReducedMotion()

  return (
    <span
      className="jd-plan-tooltip"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        aria-describedby={open ? tooltipId : undefined}
        aria-expanded={open}
        aria-label={label}
        className="jd-plan-tooltip__trigger"
        onBlur={() => setOpen(false)}
        onClick={(event) => {
          event.preventDefault()
          event.stopPropagation()
          setOpen((current) => !current)
        }}
        onFocus={() => setOpen(true)}
        type="button"
      >
        <HelpCircle aria-hidden="true" size={14} />
      </button>

      <AnimatePresence>
        {open ? (
          <motion.span
            animate={{ opacity: 1, scale: 1, y: 0 }}
            className="jd-plan-tooltip__popup"
            exit={{ opacity: 0, scale: 0.97, y: 4 }}
            id={tooltipId}
            initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.97, y: 4 }}
            role="tooltip"
            transition={{
              duration: shouldReduceMotion ? 0 : 0.16,
              ease: [0.22, 1, 0.36, 1],
            }}
          >
            {text}
          </motion.span>
        ) : null}
      </AnimatePresence>
    </span>
  )
}