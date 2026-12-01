import { createFileRoute } from '@tanstack/react-router'

import { SecretGift } from '../components/SecretGift'

export const Route = createFileRoute('/')({ component: Home })

function Home() {
  return (
    <main className="snowfall flex min-h-screen flex-col items-center justify-center px-4 py-16 text-center">
      <SecretGift />
    </main>
  )
}
