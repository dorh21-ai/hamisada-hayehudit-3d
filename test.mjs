import assert from 'node:assert/strict'
import { readFile, readdir, access } from 'node:fs/promises'
import { test } from 'node:test'
import { createHash } from 'node:crypto'

test('Production HTML references existing local assets and versioned bundles', async () => {
  const html = await readFile('dist/index.html', 'utf8')
  const links = [...html.matchAll(/(?:href|src|srcset)="\.\/([^"?]+)(?:\?[^"]*)?"/g)].map(m => m[1])
  assert.ok(links.length >= 10)
  for (const link of links) await access('dist/' + link)
  for (const ext of ['js', 'css']) {
    const name = links.find(path => path.endsWith('.' + ext))
    const data = await readFile('dist/' + name)
    const id = createHash('sha256').update(data).digest('hex').slice(0, 10)
    assert.equal(name, 'menu-' + id + '.' + ext)
  }
})

test('All six GLB models are complete and contain their own textures', async () => {
  const names = (await readdir('dist/assets')).filter(n => n.endsWith('.glb'))
  assert.deepEqual(names.sort(), ['citrus.glb', 'cucumber.glb', 'cutlet.glb', 'potato-half.glb', 'potato-wedge.glb', 'tomato.glb'])
  for (const name of names) {
    const bytes = await readFile('dist/assets/' + name)
    assert.equal(bytes.subarray(0, 4).toString(), 'glTF', name)
    assert.equal(bytes.readUInt32LE(4), 2, name)
    assert.equal(bytes.readUInt32LE(8), bytes.length, name)
    const model = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)))
    assert.ok(model.meshes.length > 0, name)
    assert.ok((model.images || []).every(i => i.bufferView !== undefined || i.uri?.startsWith('data:')), name)
  }
})
