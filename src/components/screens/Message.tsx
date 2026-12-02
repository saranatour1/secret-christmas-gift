import type { ReactNode, RefObject } from 'react'

/**
 * A card with a heading that takes focus when it appears, a line of text,
 * and a row of buttons: the shape of most screens.
 */
export function Message({
  heading,
  title,
  body,
  busy = false,
  children,
}: {
  heading: RefObject<HTMLHeadingElement | null>
  title: string
  body: ReactNode
  /** While something is still happening, like the AI check. */
  busy?: boolean
  children?: ReactNode
}) {
  return (
    <section className="card rise p-[18px]" aria-busy={busy || undefined}>
      <h2
        ref={heading}
        tabIndex={-1}
        className="text-[19px] leading-[26px] font-extrabold outline-none"
      >
        {title}
      </h2>
      <p
        aria-live={busy ? 'polite' : undefined}
        className="mt-1 text-[15px] leading-[22px] text-muted"
      >
        {body}
      </p>
      {children && <div className="mt-4 flex gap-2.5">{children}</div>}
    </section>
  )
}
