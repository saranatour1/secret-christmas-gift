import type { CSSProperties, ReactNode } from 'react'

/**
 * A little gift tag for counts, like "2 left today". `hole` is the color
 * behind the tag, which shows through its punched hole.
 */
export function GiftTag({
  children,
  hole,
  className = '',
  live = false,
}: {
  children: ReactNode
  hole?: string
  className?: string
  live?: boolean
}) {
  const style = hole ? ({ '--hole': hole } as CSSProperties) : undefined
  return (
    <p
      className={`gift-tag ${className}`}
      style={style}
      aria-live={live ? 'polite' : undefined}
    >
      {children}
    </p>
  )
}
