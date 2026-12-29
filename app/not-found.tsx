import { Recovery } from './states'
export const metadata = { title: '404 · VELORA' }
export default function NotFound() {
  return (
    <main>
      <Recovery standalone />
    </main>
  )
}
