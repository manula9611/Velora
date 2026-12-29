'use client'
import { Recovery } from './states'
export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <main>
      <Recovery retry={retry} standalone />
    </main>
  )
}
