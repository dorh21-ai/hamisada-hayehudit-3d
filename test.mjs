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

test('The slider and its poster images work without a scroll journey', async () => {
  const html = await readFile('dist/index.html', 'utf8')
  const labels = [...html.matchAll(/<button[^>]*aria-controls="scene-stage"[^>]*><span[^>]*>([^<]+)<\/span>/g)].map(m=>m[1])
  assert.deepEqual(labels, ['שניצל הבית','פילה סלמון בטריאקי','מרק עוף'])
  for(const file of ['salmon.webp','chicken-soup.webp']){
    assert.ok(html.includes('data-src="./assets/'+file+'"'))
    const poster = await readFile('dist/assets/'+file)
    assert.equal(poster.toString('ascii',8,12),'WEBP')
  }
  const css = await readFile('src/styles.css','utf8')
  for(const [,file] of css.matchAll(/url\(["']?\.\/assets\/([^'")]+)["']?\)/g))await access('dist/assets/'+file)
  const nav = await readFile('src/courses.js','utf8')
  assert.doesNotMatch(nav,/scrollTo\(|scrollBy\(|--travel/)
})

test('Rotating ingredients stay inside the word at rest and under a fast swipe', async () => {
  const {anchor,confine,pivotRadius,sway}=await import('./src/composition.js')
  const {Group,BoxGeometry,Mesh,InstancedMesh,Matrix4}=await import('three')
  const group=new Group(),slice=new Mesh(new BoxGeometry(6,8,2))
  group.add(slice)
  assert.ok(Math.abs(pivotRadius(group)-Math.sqrt(26))<1e-6)
  const bead=new InstancedMesh(new BoxGeometry(2,2,2),undefined,1)
  bead.setMatrixAt(0,new Matrix4().makeTranslation(8,0,0))
  group.add(bead)
  group.scale.setScalar(2)
  const radius=pivotRadius(group)
  assert.ok(Math.abs(radius-2*(8+Math.sqrt(3)))<1e-6)
  for(const width of [320,883,972,1177]){
    const box={left:30,top:84,width,height:width*.33}
    const [x,y]=anchor(box,.91,.13)
    for(let t=0;t<25;t+=.05){
      const delta=sway(t,.23,width)+Math.sin(7*t)*width
      const px=confine(x+delta,box.left,box.left+box.width,radius)
      const py=confine(y-delta,box.top,box.top+box.height,radius)
      assert.ok(px>=box.left+radius-1e-6 && px<=box.left+box.width-radius+1e-6)
      assert.ok(py>=box.top+radius-1e-6 && py<=box.top+box.height-radius+1e-6)
    }
  }
  assert.equal(confine(90,0,100,60),50)
})

test('The alternate Shabbat plate includes a looping flag and a matching still', async () => {
  const html = await readFile('dist/index.html','utf8')
  for(const [mode,suffix] of [['still','-still'],['motion','']]){
    const file='assets/page/shabbat-puree'+suffix+'.webp'
    assert.ok(html.includes('data-puree-'+mode+'="./'+file+'"'))
    const img=await readFile('dist/'+file)
    assert.equal(img.toString('ascii',8,12),'WEBP')
    assert.equal(img.readUIntLE(24,3)+1,2336)
    assert.equal(img.readUIntLE(27,3)+1,1752)
    const durations=[]
    for(let k=12;k<img.length;){
      const size=img.readUInt32LE(k+4)
      if(img.toString('ascii',k,k+4)==='ANIM')assert.equal(img.readUInt16LE(k+12),0)
      if(img.toString('ascii',k,k+4)==='ANMF')durations.push(img.readUIntLE(k+20,3))
      k+=8+size+(size%2)
    }
    assert.equal(durations.length,mode==='motion'?60:0)
    assert.equal(durations.reduce((a,b)=>a+b,0),mode==='motion'?2000:0)
  }
})

test('Every GLB contains geometry, indices and embedded textures', async () => {
  const names = (await readdir('dist/assets')).filter(n => n.endsWith('.glb'))
  assert.deepEqual(names.sort(), ['bowl-dish.glb', 'citrus.glb', 'cucumber.glb', 'cutlet.glb', 'delivery-box.glb', 'garnish-salmon.glb', 'garnish-soup.glb', 'potato-half.glb', 'potato-wedge.glb', 'teriyaki-salmon.glb', 'tomato.glb'])
  for (const name of names) {
    const bytes = await readFile('dist/assets/' + name)
    assert.equal(bytes.subarray(0, 4).toString(), 'glTF', name)
    assert.equal(bytes.readUInt32LE(4), 2, name)
    assert.equal(bytes.readUInt32LE(8), bytes.length, name)
    const model = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)))
    assert.ok(model.meshes.length > 0, name)
    if(name==='delivery-box.glb'){
      const nodes=new Set(model.nodes.filter(n=>n.mesh!=null).map(n=>n.name))
      for(const part of ['Printed_lid','Die_cut_front','Printed_belly_band','Back_panel','Bottom_panel',
        'Left_side_wall','Right_side_wall','Corrugated_edges','Base_slots','Kosher_seal','Chefs_sticker','Service_stamp']){
        assert.ok(nodes.has(part),part)
      }
      assert.equal(model.scenes[model.scene??0].nodes.length,1)
      assert.ok(model.images.length>=7)
    }
    if(name.startsWith('garnish-')){
      const roots=model.scenes[model.scene??0].nodes.map(i=>model.nodes[i])
      // Number 3 in the soup illustration is the dumpling in the bowl itself.
      const orders=name.includes('salmon')?[1,2,3,4,5,6,7,8,9,10,11,12]:[1,2,4,5,6,7,8,9,10,11,12,13,14,15]
      assert.deepEqual(roots.map(n=>n.extras.order).sort((a,b)=>a-b),orders)
      for(const n of roots){
        assert.ok(n.children?.length>0 && n.extras.kind, n.name)
        assert.ok(['width','height','x','y'].every(k=>Number.isFinite(n.extras[k])),n.name)
      }
    }
    if(name==='teriyaki-salmon.glb'||name==='bowl-dish.glb'||name==='delivery-box.glb'||name.startsWith('garnish-')){
      assert.ok(!model.extensionsUsed.includes('KHR_materials_unlit'),name)
      assert.ok(model.meshes.every(m=>m.primitives.every(p=>p.attributes.NORMAL!=null)),name)
      assert.ok(model.materials.some(m=>m.normalTexture),name)
    }
    if(name==='teriyaki-salmon.glb'||name==='bowl-dish.glb'){
      const expected=name==='bowl-dish.glb'?
        ['Knedel','Golden_chicken_broth','Porcelain_bowl','Spoon_brushed_silver','Stoneware_saucer']:
        ['Rear_salmon_fillet','Front_salmon_fillet','Stoneware_plate','Toasted_sesame']
      for(const part of [...expected,'Flag_fabric','Flag_reverse']){
        assert.ok(model.nodes.some(n=>n.name===part && n.mesh!=null),part)
      }
      const top=model.scenes[model.scene??0].nodes
      assert.equal(top.length,1)
      assert.equal(model.nodes[top[0]].children.length,model.meshes.length)
    }
    assert.ok(model.meshes.every(m=>m.primitives.every(prim=>model.accessors[prim.attributes.POSITION].count>=3&&model.accessors[prim.indices]?.count>=3)),name)
    if(name==='bowl-dish.glb'){
      const finish=name=>{
        const mesh=model.meshes.find(m=>m.name===name)
        const piece=mesh.primitives[0]
        assert.ok(piece.attributes.TEXCOORD_0!=null,name)
        return model.materials[piece.material]
      }
      const stock=finish('Golden_chicken_broth')
      assert.ok(stock.normalTexture && stock.pbrMetallicRoughness.baseColorTexture)
      assert.ok(stock.pbrMetallicRoughness.metallicRoughnessTexture,'Leaf contact atlas')
      assert.ok(finish('Parsley_leaf'))
      for(const part of ['Knedel','Parsley | floating sprigs','Porcelain_bowl','Spoon_brushed_silver']){
        assert.ok(finish(part).pbrMetallicRoughness.metallicRoughnessTexture,part)
      }
    }
    if(name==='teriyaki-salmon.glb'){
      for (const part of [...model.nodes,...model.meshes,...model.materials])
        assert.doesNotMatch(part.name || '',/fork/i)
    }
    assert.ok((model.images || []).every(i => i.bufferView !== undefined || i.uri?.startsWith('data:')), name)
  }
})

test('Soup motion follows the slider clock and settles after a turn', async () => {
  const { animateBroth } = await import('./src/broth.js')
  const { ShaderLib, Object3D, Vector2 } = await import('three')
  const ball=new Object3D(), liquid={scale:{y:.28},material:{normalMap:{},roughnessMap:{}}}
  ball.position.y=.15
  const sprig=new Object3D()
  sprig.name='Parsley_|_floating_sprigs'
  const parts={Knedel:ball,Golden_chicken_broth:liquid,Stoneware_saucer:{material:{}},Parsley_leaf:new Object3D()}
  const update=animateBroth({children:[sprig],getObjectByName:n=>parts[n]})
  const shader={...ShaderLib.standard,uniforms:{}}
  liquid.material.onBeforeCompile(shader)
  assert.match(shader.vertexShader,/transformed\.y \+= soupUnit/)
  assert.match(shader.fragmentShader,/refract\(-soupEye/)
  assert.match(shader.fragmentShader,/normal = normalize\(tbn \* waterN\)/)
  const {soupTime,soupSway}=shader.uniforms
  update(1,.25,.2,7,new Vector2(0,0))
  const {soupBall}=shader.uniforms
  assert.ok(soupBall.value.x<180)
  assert.ok(Math.abs(ball.position.x*1168+248-soupBall.value.x)<1e-6)
  const pausedAt=soupBall.value.clone()
  const moving=soupSway.value,y=ball.position.y
  assert.ok(moving>.1 && y>.15)
  update(1,0,.2,0)
  assert.equal(soupTime.value,1)
  assert.deepEqual(soupBall.value,pausedAt)
  assert.equal(soupSway.value,moving)
  assert.equal(ball.position.y,y)
  update(3,2,0,0)
  assert.ok(soupSway.value<moving && ball.position.y<.15)
  update.reset()
  assert.deepEqual(soupBall.value.toArray(),[248,85])
  assert.equal(ball.position.x,0)
})

test('Water picking follows rotation and excludes the near rim', async () => {
  const { hitBroth,soupUnits }=await import('./src/soupMotion.js')
  const { Matrix4,Euler,Vector3,Vector2 }=await import('three')
  const hit=new Vector2()
  for(const yaw of [0,.7,Math.PI,-1.45]){
    const matrix=new Matrix4().makeRotationFromEuler(new Euler(.58,yaw,.02))
      .scale(new Vector3(840,840,840)).setPosition(47,-33,0)
    const at=(x,z)=>new Vector3(x-6,167,z+92).divideScalar(soupUnits).applyMatrix4(matrix)
    const p=at(125,73), outside=at(-303,260)
    assert.ok(hitBroth(matrix,p.x,p.y,hit))
    assert.ok(hit.distanceTo(new Vector2(125,73))<1e-6)
    assert.ok(!hitBroth(matrix,outside.x,outside.y,hit))
    if(yaw===0){
      const rim=at(0,290)
      assert.ok(!hitBroth(matrix,rim.x,rim.y,hit))
    }
  }
})

test('Floating ingredients stay inside the bowl and recover after passing the flag',async()=>{
  const {createSoupMotion}=await import('./src/soupMotion.js')
  const {Vector2}=await import('three')
  const pick=new Vector2(23.36,-203)
  for(const fps of [15,60,120]){
    const {ball,sprig,leaf,step}=createSoupMotion()
    for(const [x,y] of [[0,0],[-214,50],[-210,-90],[30,-277],[0,-258],[323,0],[-216,122]]){
      const target=new Vector2(x,y)
      for(let i=0;i<fps;i++){
        step(1/fps,target)
        assert.ok(ball.pos.length()<=265.001 && ball.pos.distanceTo(pick)>=69.99)
        assert.ok(ball.pos.distanceTo(sprig.pos)>144 && ball.pos.distanceTo(leaf.pos)>100)
      }
      if(x===0&&y===0)assert.ok(ball.pos.length()<2)
    }
    step(3,null)
    for(const part of [ball,leaf,sprig])assert.ok(part.pos.distanceTo(part.home)<1)
  }
})

test('Home sections, anchors and accessible controls have valid targets', async () => {
  const html = await readFile('dist/index.html','utf8')
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1])
  assert.equal(new Set(ids).size,ids.length,'duplicate DOM ids')
  for (const id of ['top','about','shabbat','shabbat-order','weekday','delivery','events','contact']) {
    assert.ok(ids.includes(id), 'missing ' + id)
  }
  for (const [,id] of html.matchAll(/(?:href="#|aria-controls="|aria-labelledby=")([^"]+)"/g)) {
    for (const ref of id.split(/\s+/)) assert.ok(ids.includes(ref), 'missing target ' + ref)
  }
  assert.doesNotMatch(html, /<!-- page-sections -->|www\.figma\.com\/api\/mcp/)
  const css = await readFile('dist/' + html.match(/href="\.\/(menu-[a-f\d]+\.css)"/)[1], 'utf8')
  for (const [,file] of (html + css).matchAll(/\.\/assets\/page\/([\w.-]+)/g)) {
    const bytes = await readFile('dist/assets/page/' + file)
    if (file.endsWith('.webp')) assert.equal(bytes.toString('ascii',8,12),'WEBP',file)
    if (file.endsWith('.svg')) assert.match(bytes.toString(),/<\/svg>/,file)
  }
})
