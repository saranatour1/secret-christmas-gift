import { messages } from './messages'

export type Gift =
  | { kind: 'image'; src: string; alt: string }
  | { kind: 'message'; text: string }

// Every image in ./images is a possible gift: drop a file in and it joins the
// pool on the next build. The file name is its alt text, so `cozy-mug.jpg` is
// described as "cozy mug".
const imageUrls = import.meta.glob<string>(
  './images/*.{png,PNG,jpg,JPG,jpeg,JPEG,webp,WEBP,gif,GIF,avif,AVIF}',
  { eager: true, import: 'default' },
)

const gifts: Array<Gift> = [
  ...Object.entries(imageUrls).map(([path, src]) => ({
    kind: 'image' as const,
    src,
    alt: altFromPath(path),
  })),
  ...messages.map((text) => ({ kind: 'message' as const, text })),
]

export function pickGift(): Gift {
  return gifts[Math.floor(Math.random() * gifts.length)]
}

function altFromPath(path: string) {
  const fileName = path.slice(path.lastIndexOf('/') + 1)
  return fileName
    .replace(/\.[^.]+$/, '')
    .replace(/[-_]+/g, ' ')
    .trim()
}
