// Read-only v1.1 layout adapted from MewTree (see vendor/mewtree-LICENSE).
const stats = ['STR', 'DEX', 'CON', 'INT', 'SPD', 'CHA', 'LUCK']
const parts =
  'body head tail leg1 leg2 arm1 arm2 lefteye righteye lefteyebrow righteyebrow leftear rightear mouth'.split(
    ' ',
  )
const classOf = (c) => manualClasses.get(c.id) || c.detected || 'Collarless'
let family = new Map()
function profile(bytes, day) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.length)
  let p = 20 + 2 * v.getUint32(12, true)
  function skip() {
    const n = Number(v.getBigUint64(p, true))
    if (n > 4096 || p + 8 + n > bytes.length) throw Error('Invalid field')
    p += 8 + n
  }
  skip()
  const sex =
    v.getInt32(p, true) === v.getInt32(p + 4, true)
      ? ['Male', 'Female', 'Ditto'][v.getInt32(p, true)]
      : null
  p += 16
  skip()
  p += 80
  const mutations = parts
    .map((part, i) => ({ part, id: v.getInt32(p + i * 20, true) }))
    .filter((m) => m.id >= 300)
  p += 288
  skip()
  p += 8
  const row = (offset) =>
    stats.map((_, i) => v.getInt32(p + offset + i * 4, true))
  const baseStats = row(0),
    bonuses = row(28),
    injuries = row(56)
  if (
    baseStats.some((n) => n < 1 || n > 10) ||
    [...bonuses, ...injuries].some((n) => Math.abs(n) > 100)
  )
    throw Error('Unsupported stats')
  p += 84
  skip()
  const dead = v.getUint8(p + 4)
  if (dead > 1) throw Error('Unsupported status')
  const info = Parser.findBirthdayInfo(bytes, day)
  const detected = Object.keys(classColors).find(
    (k) => k.toLowerCase() === info.className.toLowerCase(),
  )
  return {
    sex,
    baseStats,
    bonuses,
    injuries,
    dead,
    mutations,
    detected,
    level: info.level,
    age:
      day != null && info.birthdayDay != null ? day - info.birthdayDay : null,
    abilities: Parser.buildAbilitySlots(bytes),
    gear: Parser.parseEquipmentSlots(bytes),
  }
}
function readFamily(db) {
  const graph = new Map()
  const b = db.exec("SELECT data FROM files WHERE key='pedigree'")[0]
    ?.values[0][0]
  if (!b || b.length < 24) return graph
  const v = new DataView(b.buffer, b.byteOffset, b.length)
  const id = (p) => Number(v.getBigInt64(p, true))
  const cap = id(16) + 1
  if (cap < 1 || 40 + 33 * cap > b.length) return graph
  for (let i = 0; i < cap; i++) {
    if (b[24 + i] >= 128) continue
    const p = 40 + cap + i * 32,
      child = id(p),
      coi = v.getFloat64(p + 24, true)
    if (!Number.isSafeInteger(child) || child < 0) continue
    const parents = [id(p + 8), id(p + 16)].filter(
      (x) => Number.isSafeInteger(x) && x >= 0 && x !== child,
    )
    graph.set(child, { parents, coi: coi >= 0 && coi <= 1 ? coi : null })
  }
  return graph
}
function add(root, tag, text) {
  const el = document.createElement(tag)
  el.textContent = text
  root.append(el)
  return el
}
function describe(root, c) {
  add(
    root,
    'small',
    'Experimental save decoding · verify in game. Unknown fields are left blank.',
  )
  add(
    root,
    'p',
    [
      c.sex || 'Sex unknown',
      'Age ' + (c.age == null ? '—' : c.age + ' days'),
      'Level ' + (c.level ?? '—'),
      'Detected class ' + (c.detected || '—'),
    ].join(' · '),
  )
  if (!c.baseStats) return
  const table = add(root, 'table', '')
  for (const [label, row] of [
    ['Stat', stats],
    ['Base', c.baseStats],
    ['Level Δ', c.bonuses],
    ['Injury Δ', c.injuries],
  ]) {
    const tr = add(table, 'tr', '')
    add(tr, 'th', label)
    for (const value of row) add(tr, 'td', value)
  }
  if (c.dead) add(root, 'p', 'Death flag set')
  for (const a of c.abilities)
    add(
      root,
      'p',
      a.label +
        ' · ' +
        lookup(
          a.label.startsWith('Active') ? 'ability' : 'passive',
          a.abilityId,
        ) +
        (a.tier ? ' · tier ' + a.tier : ''),
    )
  for (const g of c.gear || [])
    if (g.itemId)
      add(
        root,
        'p',
        ['Hat', 'Glasses', 'Necklace', 'Weapon', 'Trinket'][g.blobSlot] +
          ' · ' +
          lookup('item', g.itemId),
      )
  for (const m of c.mutations)
    add(root, 'p', lookup('mutation', m.part + ' ' + m.id))
  if (!c.abilities.length || !c.gear)
    add(root, 'small', 'Some ability or equipment slots unavailable.')
}

function baseCode(f) {
  return f.code.toLowerCase().replace(/(?:_plus\d+)+$/, '')
}
function variant(f) {
  const suffix = f.code.slice(baseCode(f).length)
  return (
    (f.rarity === 2
      ? 'Rare (inferred)'
      : f.rarity === 0
        ? 'Standard'
        : 'Unknown rarity') + suffix
  )
}
function footprint(f) {
  const rows = entry(f)?.shape_matrix
  return Array.isArray(rows) ? (rows.join('').match(/[12]/g) || []).length : 0
}
// 0/1 knapsack over physical copies. Descending counts prevent reusing a copy.
function optimize(room, metric, limit, budget) {
  const pool = items
    .filter((f) => score(f, metric) > 0)
    .sort(
      (a, b) =>
        score(b, metric) - score(a, metric) ||
        Number(b.room === room) - Number(a.room === room),
    )
  if (!budget) return pool.slice(0, limit)
  const rows = Array.from(
    { length: Math.min(limit, budget, pool.length) + 1 },
    () => new Map(),
  )
  let best = { points: 0, cost: 0 }
  rows[0].set(0, best)
  for (const piece of pool) {
    const size = footprint(piece)
    if (!size || size > budget) continue
    for (let n = rows.length - 1; n > 0; n--) {
      for (const prev of rows[n - 1].values()) {
        const cost = prev.cost + size,
          points = prev.points + score(piece, metric)
        if (cost > budget || (rows[n].get(cost)?.points ?? 0) >= points)
          continue
        const node = { cost, points, piece, prev }
        rows[n].set(cost, node)
        if (
          points > best.points ||
          (points === best.points && cost < best.cost)
        )
          best = node
      }
    }
  }
  const picks = []
  for (let node = best; node.piece; node = node.prev) picks.push(node.piece)
  return picks
}

let importedFile = null
const openSave = async (file) => {
  const SQL = await initSqlJs({ locateFile: (x) => 'vendor/' + x })
  return new SQL.Database(new Uint8Array(await file.arrayBuffer()))
}
async function importSave() {
  const file = this.files[0]
  if (!file) return
  this.value = ''
  this.disabled = true
  $('status').textContent = 'Reading locally…'
  let db
  try {
    db = await openSave(file)
    const rows = db.exec('SELECT key,data FROM furniture')[0]?.values || []
    const count = db.exec('SELECT COUNT(*) FROM cats')[0].values[0][0]
    const pieces = []
    for (const [id, b] of rows) {
      try {
        pieces.push({ id, ...decode(b) })
      } catch {}
    }
    importedFile = file
    items = pieces
    manualClasses.clear()
    classSaveKey = 'mewgenics.classes.v1:' + file.name
    draft = null
    history = []
    selected = null
    for (const key of ['result', 'memorial', 'designerRooms', 'detailbody'])
      $(key).replaceChildren()
    $('detail').close()
    $('catRoom').replaceChildren(new Option('All rooms', ''))
    try {
      loadColony(db)
    } catch (error) {
      houseCats = []
      family.clear()
      $('catStatus').textContent = 'Household decode error: ' + error.message
      drawCats()
    }
    refreshTools()
    $('status').textContent =
      items.length +
      ' furniture placements decoded · ' +
      (rows.length - items.length) +
      ' unreadable · ' +
      count +
      ' historical/all cat records'
    const rooms = [...new Set(items.map((f) => f.room))].sort()
    $('room').replaceChildren(
      new Option('All rooms', ''),
      ...rooms.map((r) => new Option(r, r)),
    )
    $('target').replaceChildren(
      ...rooms.filter((r) => r !== 'Unassigned').map((r) => new Option(r, r)),
    )
    render()
    guideView()
    if (!$('designer').hidden) drawDesigner()
  } catch (error) {
    $('status').textContent =
      'Import error: ' +
      error.message +
      (importedFile ? ' · Previous import retained.' : '')
  } finally {
    db?.close()
    this.disabled = false
  }
}
