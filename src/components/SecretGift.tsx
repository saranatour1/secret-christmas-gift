import type { TimeOfDay } from '../gifts/scenes'
import { GiftTag } from './GiftTag'
import { Garland } from './Garland'
import { PaintedBackground } from './PaintedBackground'
import { Support } from './Support'
import { LimitScreen } from './screens/LimitScreen'
import {
  CheckingScreen,
  RejectedScreen,
  SentScreen,
} from './screens/NoteResultScreens'
import { RevealedScreen } from './screens/RevealedScreen'
import { WrappedScreen } from './screens/WrappedScreen'
import { WriteScreen } from './screens/WriteScreen'
import { leftToday } from './screens/words'
import { useGiftFlow } from './useGiftFlow'

/**
 * Light on the table for each time of day: soft window light in the morning,
 * bright at midday, a low amber glow at night. The edges fall off a little.
 */
const LIGHTS: Record<TimeOfDay, string> = {
  morning: light('rgb(255 214 150 / 0.2)', 'rgb(20 8 2 / 0.4)'),
  midday: light('rgb(255 236 205 / 0.14)', 'rgb(20 8 2 / 0.32)'),
  night: light('rgb(255 170 90 / 0.22)', 'rgb(10 4 1 / 0.6)'),
}

/**
 * The page: the painting and light behind it, the garland, the tag with
 * today's count (tied to the present while there is one), and the screen
 * the visitor is on. What each screen shows is in screens/; how the visitor
 * moves between them is in useGiftFlow and gifts/flow.ts.
 */
export function SecretGift() {
  const flow = useGiftFlow()
  const { state, time, scene, background } = flow
  const { screen, note } = state

  return (
    <main className="table-top relative flex min-h-screen flex-col overflow-hidden text-ink">
      <PaintedBackground background={background} />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-[background] duration-700"
        style={{ background: time ? LIGHTS[time] : undefined }}
      />
      <Garland />
      <div className="relative mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center gap-[18px] px-5 pt-16 pb-7 lg:max-w-[540px]">
        {!['wrapped', 'opening', 'revealed', 'distress'].includes(screen) && (
          <GiftTag live className="-mb-1 -rotate-3 self-center">
            {leftToday(state)}
          </GiftTag>
        )}
        {(screen === 'wrapped' || screen === 'opening') && (
          <WrappedScreen flow={flow} />
        )}
        {screen === 'revealed' && note && scene && (
          <RevealedScreen flow={flow} note={note} scene={scene} />
        )}
        {screen === 'write' && <WriteScreen flow={flow} />}
        {screen === 'checking' && <CheckingScreen flow={flow} />}
        {screen === 'distress' && (
          <Support
            heading={flow.heading}
            comfort={state.comfort}
            writtenIn={state.sentNote}
            onBack={flow.goBack}
          />
        )}
        {screen === 'rejected' && <RejectedScreen flow={flow} />}
        {screen === 'sent' && <SentScreen flow={flow} />}
        {screen === 'limit' && <LimitScreen flow={flow} />}
      </div>
    </main>
  )
}

function light(glow: string, edges: string) {
  return `radial-gradient(90% 55% at 50% 0%, ${glow} 0%, transparent 70%), radial-gradient(140% 100% at 50% 45%, transparent 50%, ${edges} 100%)`
}
