import { createHash } from 'node:crypto'
import { readFile, writeFile, readdir, unlink } from 'node:fs/promises'
import { build } from 'esbuild'

const [template, css, result] = await Promise.all([
  readFile('src/index.html', 'utf8'),
  readFile('src/styles.css'),
  build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', write: false })
])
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
