import { createHash } from 'node:crypto'
import { readFile, writeFile, readdir, unlink } from 'node:fs/promises'
import { build } from 'esbuild'

const sections = ['story', 'market', 'delivery', 'tail']
const read = file => readFile('src/' + file, 'utf8')
const [shell, sheets, parts, result] = await Promise.all([
  read('index.html'),
  Promise.all(['styles', ...sections].map(name => read(name + '.css'))),
  Promise.all(sections.map(name => read(name + '.html'))),
  build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', write: false })
])
// Reserve space for the outlined Hebrew headings before lazy-loading their SVGs.
const content = parts.join('\n')
const art = new Map()
const vectors = new Set([...content.matchAll(/src="\.\/(assets\/page\/[\w-]+\.svg)"/g)].map(m => m[1]))
await Promise.all([...vectors].map(async file => {
  const svg = await readFile('dist/' + file, 'utf8')
  const box = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/)
  if (box) art.set(file, box[1] + ' / ' + box[2])
}))
const sectionsHTML = content.replace(/<img [^>]*src="\.\/(assets\/page\/[\w-]+\.svg)"[^>]*>/g, (tag, file) =>
  !art.has(file) || tag.includes('style=') ? tag : tag.replace('<img ', '<img style="aspect-ratio:auto ' + art.get(file) + '" '))
const template = shell.replace('<!-- page-sections -->', () => sectionsHTML)
const css = sheets.join('\n')
const js = result.outputFiles[0].contents
const filename = (data, ext) => 'menu-' + createHash('sha256').update(data).digest('hex').slice(0, 10) + '.' + ext
const script = filename(js, 'js')
const styles = filename(css, 'css')
const html = template.replace('./bundle.js', './' + script).replace('./styles.css', './' + styles)
await Promise.all([writeFile('dist/' + script, js), writeFile('dist/' + styles, css)])
await writeFile('dist/index.html', html)
for (const file of await readdir('dist')) {
  if (/^menu-[0-9a-f]{10}\.(css|js)$/.test(file) && file !== script && file !== styles) {
    await unlink('dist/' + file)
  }
}
console.log('Built dist/index.html', script, styles)
