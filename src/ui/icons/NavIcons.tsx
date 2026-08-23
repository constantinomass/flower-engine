type IconProps = { className?: string }

export const FeedIcon = ({ className }: IconProps) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 3v18M5 12h14" /><circle cx="12" cy="12" r="8.5" />
  </svg>
)

export const MemoryIcon = ({ className }: IconProps) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
    <path d="M4 14c2.4-7.2 5.1-7.2 8 0s5.5 7.2 8 0" /><path d="M4 10c2.4-7.2 5.1-7.2 8 0s5.5 7.2 8 0" />
  </svg>
)

export const BiologyIcon = ({ className }: IconProps) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
    <ellipse cx="12" cy="12" rx="6" ry="9" /><path d="M12 3c-2 5-2 13 0 18M6.5 10.5c4 1.4 7 1.4 11 0" />
  </svg>
)

export const GenealogyIcon = ({ className }: IconProps) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 20V9M12 13 6 7M12 12l6-6" /><circle cx="6" cy="6" r="2" /><circle cx="18" cy="5" r="2" /><circle cx="12" cy="20" r="2" />
  </svg>
)

export const MotionIcon = ({ className }: IconProps) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="5" r="2" /><path d="M12 7v6m0-3-5 3m5-3 5 3m-5 0-4 7m4-7 4 7" /><path d="M4 7c-2 3-2 7 0 10M20 7c2 3 2 7 0 10" />
  </svg>
)

export const SetIcon = ({ className }: IconProps) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
    <path d="M4 18V7l8-4 8 4v11l-8 3-8-3Z" /><path d="M4 7l8 4 8-4M12 11v10" />
  </svg>
)

export const AbletonIcon = ({ className }: IconProps) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
    <path d="M5 4v16M9 4v16M13 4l6 4M13 9l6 4M13 14l6 4" />
  </svg>
)
