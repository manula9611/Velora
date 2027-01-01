import { build } from 'esbuild'
import { readFile, writeFile } from 'node:fs/promises'
import { renderToString } from 'react-dom/server'
import { site } from '../app/site'
import Cinema from '../app/cinema'

// The Preact aliases apply only to the browser bundle. React renders the opening HTML.
async function buildClient() {
  const {
    metafile: { outputs },
  } = await build({
    entryPoints: ['app/client.tsx'],
    outdir: 'public/cinema',
    publicPath: '/cinema',
    entryNames: '[name]-[hash]',
    platform: 'browser',
    alias: {
      'react-dom/client': 'preact/compat/client',
      'react-dom': 'preact/compat',
      'react/jsx-runtime': 'preact/jsx-runtime',
      react: 'preact/compat',
    },
    target: 'es2022',
    format: 'esm',
    minify: true,
    charset: 'utf8',
    bundle: true,
    external: ['/art/*'],
    splitting: true,
    metafile: true,
    loader: { '.woff2': 'file', '.woff': 'file' },
    define: { 'process.env.NODE_ENV': '"production"' },
  })
  const entry = Object.keys(outputs).find((path) => outputs[path].entryPoint === 'app/client.tsx')
  if (!entry || !outputs[entry].cssBundle) throw Error('Missing cinema entry or stylesheet')
  const url = (path: string) => path.slice('public'.length)
  const fonts = Object.keys(outputs).filter((path) =>
    /barlow-condensed-latin-700-normal-[\w-]+\.woff2$/.test(path),
  )
  const modules = new Set<string>()
  function dependencies(path: string) {
    for (const ref of outputs[path].imports) {
      if (ref.kind !== 'import-statement' || modules.has(ref.path)) continue
      modules.add(ref.path)
      dependencies(ref.path)
    }
  }
  dependencies(entry)
  const css = await readFile(outputs[entry].cssBundle, 'utf8')
  const icon = await readFile('public' + site.icons.icon, 'base64')
  const markup = renderToString(<Cinema />)
  const html = `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${site.title}</title>
<link rel="preload" href="/api/state" as="fetch" crossorigin>
<meta name="description" content="${site.description}">
<link rel="icon" type="image/svg+xml" href="data:image/svg+xml;base64,${icon}">
<link rel="preload" as="image" media="(max-width: 767px)" type="image/avif" fetchpriority="high" href="/responsive/wide-102.avif">
<link rel="preload" as="image" media="(min-width: 768px)" fetchpriority="high" href="/art/wide-102.webp">
${[...modules].map((path) => '<link rel="modulepreload" href="' + url(path) + '">').join('\n')}
<script type="module" src="${url(entry)}"></script>
${fonts.map((path) => '<link rel="preload" as="font" type="font/woff2" crossorigin href="' + url(path) + '">').join('\n')}
<style>${css}</style>
</head><body><div id="cinema">${markup}</div></body></html>`
  await writeFile('public/cinema.html', html)
}

void buildClient()
