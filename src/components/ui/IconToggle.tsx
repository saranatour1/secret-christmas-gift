import { Toggle, ToggleIcon } from '@ui-sdk/react/toggle'
import { Tooltip, TooltipContent, TooltipTrigger } from '@ui-sdk/react/tooltip'
import type { ComponentProps, ReactNode } from 'react'

type Props = Omit<ComponentProps<typeof Toggle>, 'children'> & {
  /** What it does, as its name and in its tooltip. The same pressed or not. */
  label: string
  icon: ReactNode
}

/**
 * A round toggle showing only an icon. Its tooltip names it, so screen
 * readers and agents get the same words people see on hover or focus. In a
 * ToggleGroup, give it a `value`.
 */
export function IconToggle({ label, icon, className, ...props }: Props) {
  const classes = ['btn btn-icon', className].filter(Boolean).join(' ')
  return (
    <Tooltip type="label">
      <TooltipTrigger render={<Toggle className={classes} {...props} />}>
        <ToggleIcon>{icon}</ToggleIcon>
      </TooltipTrigger>
      <TooltipContent className="tooltip">{label}</TooltipContent>
    </Tooltip>
  )
}
