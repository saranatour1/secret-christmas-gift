import {
  Menu,
  MenuContent,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuTrigger,
} from '@ui-sdk/react/menu'
import { useRef, useState } from 'react'

import type { ReportReason } from '../../../convex/lib/moderation'

/** What a reader can say is wrong with a note, in the order shown. */
const REASONS: Array<{ reason: ReportReason; label: string }> = [
  { reason: 'mean', label: 'Mean or hurtful' },
  { reason: 'personal_details', label: 'About a real person' },
  { reason: 'spam', label: 'Spam or an ad' },
  { reason: 'other', label: 'Something else' },
]

const THANKS =
  'Thanks for telling us. A person will look at it, and you won’t get this note again.'

/**
 * "Report this note", opening a menu of reasons. `onReport` sends the report
 * and resolves to null once it's in, or to a hint to show if it isn't. The
 * chosen item stays pending meanwhile. Once reported, the link gives way to a
 * thank-you, and focus moves to it, so nobody is left on a vanished button.
 */
export function ReportMenu({
  onReport,
}: {
  onReport: (reason: ReportReason) => Promise<string | null>
}) {
  const [reported, setReported] = useState(false)
  const [said, setSaid] = useState('')
  const done = useRef(false)
  const message = useRef<HTMLParagraphElement>(null)

  async function report(reason: string) {
    setSaid('')
    const problem = await onReport(reason as ReportReason)
    done.current = problem === null
    setSaid(problem ?? THANKS)
  }

  return (
    <div className="mt-2.5">
      {!reported && (
        <Menu
          onAction={report}
          onOpenChangeComplete={(open) => {
            if (!open && done.current) setReported(true)
          }}
        >
          <MenuTrigger className="link-button">Report this note</MenuTrigger>
          <MenuContent
            className="menu"
            finalFocus={() => (done.current ? message.current : null)}
          >
            <MenuGroup>
              <MenuGroupLabel className="menu-label">
                What’s wrong with it?
              </MenuGroupLabel>
              {REASONS.map(({ reason, label }) => (
                <MenuItem key={reason} value={reason} className="menu-item">
                  {label}
                </MenuItem>
              ))}
            </MenuGroup>
          </MenuContent>
        </Menu>
      )}
      <p
        ref={message}
        tabIndex={-1}
        aria-live="polite"
        className="mt-2 text-sm leading-5 text-muted outline-none empty:mt-0"
      >
        {said}
      </p>
    </div>
  )
}
