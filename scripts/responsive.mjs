import { mkdir, readdir } from 'node:fs/promises'
import sharp from 'sharp'

// Keep the subject in frame without sending the off-screen edges to phones.
const focus = { 'wide-100.webp': 0.5, 'wide-101.webp': 0.94, 'wide-103.webp': 0.16 }
const out = 'public/responsive'
await mkdir(out, { recursive: true })
for (const name of await readdir('public/art')) {
  if (!/^(wide|film)-\d+\.webp$/.test(name)) continue
  const image = sharp('public/art/' + name)
  if (name.startsWith('wide-')) {
    await image
      .clone()
      .resize(384)
      .webp({ quality: 72 })
      .toFile(out + '/' + name.replace('wide-', 'preview-'))
    const { width, height } = await image.metadata()
    const crop = Math.min(width, Math.round(height * 1.3))
    image
      .extract({
        left: Math.round((width - crop) * (focus[name] ?? 0.74)),
        top: 0,
        width: crop,
        height,
      })
      .resize({ width: 600, withoutEnlargement: true })
      .avif({ quality: 47, effort: 4 })
    await image.toFile(out + '/' + name.replace('.webp', '.avif'))
  } else {
    await image
      .resize({ width: 192, withoutEnlargement: true })
      .webp({ quality: 66, effort: 5 })
      .toFile(out + '/' + name)
  }
}
