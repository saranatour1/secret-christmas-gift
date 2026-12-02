import { Button as BaseButton } from '@ui-sdk/react/button'
import type { ComponentProps } from 'react'

type Props = ComponentProps<typeof BaseButton> & {
  /** `primary` for the one main action on a card; `secondary` otherwise. */
  variant?: 'primary' | 'secondary'
  /** Shares a row's width with the buttons beside it. */
  grow?: boolean
}

/**
 * The app's button: ui-sdk's Button in the cozy style. Return a Promise from
 * `onClick` to keep it pending until the action finishes: it keeps focus,
 * ignores more presses, and tells screen readers after a second. Mark
 * content `data-show="idle"` or `data-show="pending"` to swap what it says.
 */
export function Button({
  variant = 'secondary',
  grow = false,
  className,
  ...props
}: Props) {
  const classes = [
    'btn',
    variant === 'primary' && 'btn-primary',
    grow && 'flex-1',
    className,
  ]
  return <BaseButton className={classes.filter(Boolean).join(' ')} {...props} />
}
