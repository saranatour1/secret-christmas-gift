import type { DetailedHTMLProps, HTMLAttributes } from 'react'
import type { ParallaxIdle, ParallaxTrigger } from 'img-auto-parallax'

// Lets JSX use <img-auto-parallax> with the attributes this app sets.
declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'img-auto-parallax': DetailedHTMLProps<
        HTMLAttributes<HTMLElement>,
        HTMLElement
      > & {
        src: string
        alt: string
        crossOrigin?: 'anonymous'
        idle?: ParallaxIdle
        trigger?: ParallaxTrigger
        'src-depth'?: string
        strength?: number
        disabled?: boolean
      }
    }
  }
}
