import { useEffect, useState } from 'react'
import type { RefObject } from 'react'

import { visitorCountry } from '../gifts/country'
import { helplinesFor, telOf } from '../gifts/helplines'
import { Button } from './ui/Button'

type Lang = 'en' | 'ar'

const COPY: Record<
  Lang,
  {
    title: string
    body: string
    talk: string
    text: string
    more: string
    danger: string
    note: string
    back: string
  }
> = {
  en: {
    title: 'It sounds like you’re carrying a lot right now.',
    body: 'Your note won’t be sent to anyone. Things sound really hard, and you deserve kindness too. Talking to someone can help, and it’s free.',
    talk: 'Call',
    text: 'call or text',
    more: 'Find a free, confidential helpline near you',
    danger:
      'If you might act on thoughts of ending your life, call your local emergency number now.',
    note: 'A note for you',
    back: 'Back',
  },
  ar: {
    title: 'يبدو أنك تحمل الكثير الآن.',
    body: 'لن تُرسل رسالتك لأحد. يبدو أن الأمور صعبة جدًا، وأنت تستحق اللطف أيضًا. الحديث مع أحد قد يساعد، وهو مجاني.',
    talk: 'اتصل',
    text: 'اتصال أو رسالة',
    more: 'ابحث عن خط مساعدة مجاني وسري قريب منك',
    danger: 'إذا كنت قد تؤذي نفسك الآن، اتصل برقم الطوارئ المحلي فورًا.',
    note: 'رسالة لك',
    back: 'رجوع',
  },
}

/**
 * What a writer sees when their note reads as them struggling: a warm word,
 * helplines for their country, and a kind note from someone else.
 */
export function Support({
  heading,
  comfort,
  writtenIn,
  onBack,
}: {
  heading: RefObject<HTMLHeadingElement | null>
  comfort: string
  /** The note they wrote, to answer in its language. */
  writtenIn: string
  onBack: () => void
}) {
  const lang: Lang = /[\u0600-\u06ff]/.test(writtenIn) ? 'ar' : 'en'
  const copy = COPY[lang]
  const [country, setCountry] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    visitorCountry()
      .then((c) => {
        if (live) setCountry(c)
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [])

  const { lines, more } = helplinesFor(country)

  return (
    <section
      className="card rise p-[18px]"
      lang={lang}
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
    >
      <h2
        ref={heading}
        tabIndex={-1}
        className="text-[19px] leading-[26px] font-extrabold outline-none"
      >
        {copy.title}
      </h2>
      <p className="mt-1 text-[15px] leading-[22px] text-muted">{copy.body}</p>
      <ul className="mt-3.5 flex flex-col gap-2">
        {lines.map((line) => (
          <li key={line.name + line.number}>
            <a className="btn w-full justify-between" href={telOf(line.number)}>
              <span>{line.name}</span>
              <span>
                {copy.talk}{' '}
                <span className="tabular-nums" dir="ltr">
                  {line.number}
                </span>
                {line.text ? ` · ${copy.text}` : ''}
              </span>
            </a>
          </li>
        ))}
        <li>
          <a
            className="btn w-full"
            href={more}
            target="_blank"
            rel="noreferrer"
          >
            {copy.more}
          </a>
        </li>
      </ul>
      <p className="mt-2.5 text-sm leading-5 text-muted">{copy.danger}</p>
      <div className="mt-4 rounded-xl bg-paper px-3.5 py-3 shadow-[inset_0_0_0_1.5px_#d9bd98]">
        <p className="text-sm font-semibold text-muted">{copy.note}</p>
        <p
          className="mt-1 font-hand text-lg leading-[27px] font-medium"
          dir="auto"
        >
          {comfort}
        </p>
      </div>
      <div className="mt-4 flex gap-2.5">
        <Button grow onClick={onBack}>
          {copy.back}
        </Button>
      </div>
    </section>
  )
}
