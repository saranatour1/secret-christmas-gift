import { SCENES } from '../gifts/scenes'
import type { Scene } from '../gifts/scenes'
import { GiftTag } from './GiftTag'

/**
 * The scene for this time of day, as a polaroid on the table, with a tag for
 * today's count. Changing scenes cross-fades between them.
 */
export function ScenePrint({ scene, tag }: { scene?: Scene; tag: string }) {
  return (
    <figure className="relative mx-auto mt-3 mb-0 w-full max-w-[290px] short:max-w-[220px] -rotate-2 rounded-[4px] bg-cream px-2.5 pt-2.5 shadow-[0_2px_4px_rgb(30_12_4/0.3),0_18px_34px_-14px_rgb(30_12_4/0.65)] lg:max-w-[330px]">
      <div className="relative aspect-square overflow-hidden rounded-[2px] bg-[#f4f1ea]">
        {SCENES.map((s) => {
          const shown = s.key === scene?.key
          return (
            <img
              key={s.key}
              src={s.url}
              alt={shown ? s.alt : ''}
              aria-hidden={shown ? undefined : true}
              className="absolute inset-0 size-full object-cover transition-opacity duration-400 motion-reduce:transition-none"
              style={{ opacity: shown ? 1 : 0 }}
            />
          )
        })}
      </div>
      <figcaption className="px-1 pt-2 pb-3 text-center font-hand text-base leading-[22px] font-semibold text-caption">
        {scene?.label ?? ' '}
      </figcaption>
      <GiftTag live className="absolute -top-3.5 -right-3.5 rotate-[7deg]">
        {tag}
      </GiftTag>
    </figure>
  )
}
