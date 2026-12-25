const byId = (id) => houseCats.find((c) => c.id === id)
const labelFor = (id) =>
  (byId(id)?.name || pastNames.get(id) || 'Cat') + ' #' + id
const parents = (id) => family.get(id)?.parents || []
const mutationKey = (m) => m.part + ' ' + m.id
const party = new Set()
function refreshTools() {
  pastNames.clear()
  party.clear()
  $('logRun').reset()
  $('journalStatus').textContent = ''
  for (const key of ['focusCat', 'mate']) {
    $(key).replaceChildren(
      ...houseCats.map((c) => new Option(labelFor(c.id), c.id)),
    )
  }
  $('mutation').replaceChildren(
    new Option('Any', ''),
    ...[
      ...new Set(houseCats.flatMap((c) => c.mutations?.map(mutationKey) || [])),
    ].map((m) => new Option(m, m)),
  )
  $('mate').selectedIndex = houseCats.length > 1 ? 1 : -1
  compare()
  partyView()
}
function lineage(id) {
  const seen = new Set([id])
  for (const current of seen) for (const p of parents(current)) seen.add(p)
  return seen
}
function compare() {
  const root = $('comparison'),
    tree = $('tree')
  root.replaceChildren()
  tree.replaceChildren()
  const a = byId(Number($('focusCat').value))
  if (!a) return add(root, 'p', 'Import a household first.')
  const b = $('mate').value !== '' && byId(Number($('mate').value))
  const ancestors = lineage(a.id)
  const related = (c) => [...lineage(c.id)].filter((id) => ancestors.has(id))
  const index = $('trait').selectedIndex,
    target = $('mutation').value
  const cards = add(root, 'div', '')
  cards.className = 'tiles'
  for (const c of new Set([a, b])) {
    if (!c) continue
    const card = add(cards, 'article', '')
    card.append(portrait(c))
    add(card, 'h3', labelFor(c.id) + ' · ' + classOf(c))
    add(
      card,
      'p',
      c.baseStats?.map((n, i) => stats[i] + ' ' + n).join(' · ') ||
        'Stats unknown',
    )
    const coi = family.get(c.id)?.coi
    add(
      card,
      'p',
      'Inbreeding coefficient · ' +
        (coi == null ? 'unknown' : (100 * coi).toFixed(2) + '%'),
    )
    add(
      card,
      'small',
      c.mutations?.map(mutationKey).join(', ') || 'No mutation IDs detected',
    )
  }
  if (b) {
    const shared = related(b)
    add(
      root,
      'p',
      a === b
        ? 'Choose two different cats.'
        : shared.length
          ? 'Related through ' + shared.map(labelFor).join(', ')
          : 'No shared ancestry found. Incomplete records cannot rule out relatives.',
    )
  }
  const candidates = houseCats.filter(
    (c) => c !== a && !c.dead && c.baseStats && !related(c).length,
  )
  const match = (c) =>
    target && c.mutations.some((m) => mutationKey(m) === target) ? 1 : 0
  candidates.sort(
    (x, y) => match(y) - match(x) || y.baseStats[index] - x.baseStats[index],
  )
  add(root, 'h3', 'Compare next · known relatives excluded')
  if (!candidates.length)
    add(root, 'small', 'No other candidates with decoded stats.')
  for (const c of candidates.slice(0, 5)) {
    add(
      root,
      'button',
      labelFor(c.id) +
        ' · ' +
        stats[index] +
        ' ' +
        c.baseStats[index] +
        (match(c) ? ' · match' : ''),
    ).onclick = () => {
      $('mate').value = c.id
      compare()
    }
  }
  function link(node, id) {
    add(node, 'button', labelFor(id)).onclick = () => drawTree(id)
  }
  function drawTree(id) {
    tree.replaceChildren()
    add(tree, 'h3', 'Family · select a cat to trace its line')
    function branch(node, key, depth) {
      const box = add(node, 'div', '')
      box.className = 'branch'
      link(box, key)
      if (depth < 3) for (const p of parents(key)) branch(box, p, depth + 1)
    }
    branch(tree, id, 0)
    if (!parents(id).length) add(tree, 'small', 'Parents unknown')
    for (const group of ['Offspring', 'Siblings and half siblings']) {
      add(tree, 'h4', group)
      const ids = [...family.keys()].filter(
        (k) =>
          k !== id &&
          (group === 'Offspring'
            ? parents(k).includes(id)
            : parents(k).some((p) => parents(id).includes(p))),
      )
      if (!ids.length) add(tree, 'small', 'None recorded')
      ids.forEach((k) => link(tree, k))
    }
  }
  drawTree(a.id)
}
$('trait').append(...stats.map((s) => new Option(s, s)))
for (const key of ['trait', 'mutation', 'focusCat', 'mate'])
  $(key).onchange = compare
const members = () => [...party].map(byId)
const composition = () =>
  members()
    .map((c) => labelFor(c.id) + ' · ' + classOf(c))
    .join(' / ')
const journalKey = () => 'mewgenics.journal.v1:' + classSaveKey
function runs() {
  const list = JSON.parse(localStorage.getItem(journalKey()) || '[]')
  if (!Array.isArray(list)) throw Error()
  return list
}
function partyView() {
  const choices = $('choices')
  choices.replaceChildren()
  $('composition').textContent =
    composition() ||
    (houseCats.length ? 'No party selected' : 'Import a household first.')
  for (const c of houseCats) {
    const btn = add(
      choices,
      'button',
      labelFor(c.id) + ' · ' + classOf(c) + ' · Lv ' + (c.level ?? '—'),
    )
    btn.setAttribute('aria-pressed', party.has(c.id))
    btn.disabled = !!c.dead || (!party.has(c.id) && party.size >= 4)
    btn.onclick = () => {
      if (!party.delete(c.id)) party.add(c.id)
      partyView()
    }
  }
  $('runs').replaceChildren()
  if (!classSaveKey) return
  try {
    for (const run of runs()) {
      const card = add($('runs'), 'article', '')
      add(card, 'h3', run.location + ' · ' + run.outcome)
      add(card, 'p', run.date + ' · ' + run.party)
      for (const key of ['rewards', 'injuries', 'deaths'])
        if (run[key]) add(card, 'p', key + ' · ' + run[key])
    }
  } catch {
    $('journalStatus').textContent = 'Cannot read local journal.'
  }
}
$('empty').onclick = () => {
  party.clear()
  partyView()
}
$('suggest').onclick = () => {
  party.clear()
  const sorted = houseCats
    .filter((c) => !c.dead)
    .sort((a, b) => (b.level ?? -1) - (a.level ?? -1))
  const bestByClass = new Map()
  for (const cat of sorted) {
    if (!bestByClass.has(classOf(cat))) bestByClass.set(classOf(cat), cat)
  }
  for (const c of [...bestByClass.values(), ...sorted]) {
    if (party.size === 4) break
    party.add(c.id)
  }
  partyView()
}
$('logRun').onsubmit = (e) => {
  e.preventDefault()
  if (!party.size) {
    $('journalStatus').textContent = 'Select a party first.'
    return
  }
  try {
    const record = {
      ...Object.fromEntries(new FormData(e.target)),
      party: composition(),
      date: new Date().toLocaleDateString(),
    }
    localStorage.setItem(journalKey(), JSON.stringify([record, ...runs()]))
    e.target.reset()
    $('journalStatus').textContent = 'Recorded on this device.'
    partyView()
  } catch {
    $('journalStatus').textContent = 'Storage unavailable. Entry not saved.'
  }
}

const references = new Map()
function effects(e) {
  return Object.entries(e.stats || {})
    .filter(([, n]) => Number(n))
    .map(([key, n]) => key + ' ' + (n > 0 ? '+' : '') + n)
    .join(' · ')
}
function lookup(kind, id) {
  const e = references.get(kind + ':' + id)
  return e ? [e.name, e.description].filter(Boolean).join(' · ') : id
}
async function loadGuide() {
  $('reloadGuide').disabled = true
  $('guideStatus').textContent = 'Loading public catalogs…'
  const failures = []
  await Promise.all(
    ['ability', 'passive', 'item', 'mutation'].map(async (kind) => {
      const key = kind === 'ability' ? 'abilities' : kind + 's'
      const file = key + (kind === 'item' ? '_db' : '_combined') + '.json'
      for (const host of [
        base,
        'https://raw.githubusercontent.com/mewcodex/mewcodex.github.io/master/',
      ]) {
        try {
          const response = await fetch(host + file, {
            signal: AbortSignal.timeout(15000),
          })
          if (!response.ok) continue
          const json = await response.json()
          for (const e of json[key] || json) {
            const id =
              kind === 'mutation'
                ? e.part + ' ' + e.mutation_id
                : e[kind + '_code']
            if (!id) continue
            const name = e.display_name || e[kind + '_name'] || id
            const description = [
              e.description || e.description_texts?.en,
              effects(e),
              e.rarity,
            ]
              .filter(Boolean)
              .join(' · ')
            references.set(kind + ':' + id, { kind, id, name, description })
          }
          return
        } catch {}
      }
      failures.push(key)
    }),
  )
  $('reloadGuide').disabled = false
  $('guideStatus').textContent =
    references.size +
    ' game records loaded.' +
    (failures.length ? ' Unavailable: ' + failures.join(', ') : '')
  guideView()
}
let pageSize = 40
function guideView() {
  if ($('guide').hidden) return
  const q = $('query').value.toLowerCase(),
    category = $('kind').value
  const metric = $('priority').value,
    missing = $('missing').checked
  const stock = new Map()
  for (const f of items) {
    const key = baseCode(f)
    stock.set(key, 1 + (stock.get(key) || 0))
  }
  if (missing && !classSaveKey) {
    $('entries').textContent = 'Import a save to compare furniture.'
    $('more').hidden = true
    return
  }
  const list = missing || metric ? [] : [...references.values()]
  for (const [id, e] of catalog) {
    const count = stock.get(id) || 0
    const value = Number(e.stats?.[metric]) || 0
    if (
      (missing && (count || e.removed || e.special)) ||
      (metric && value <= 0)
    )
      continue
    list.push({
      kind: 'furniture',
      id,
      name: e.furniture_name || id,
      value,
      description: [
        e.description,
        effects(e),
        e.set,
        e.can_be_rare ? 'Rare eligible' : '',
        e.has_rare ? 'Rare variant listed' : '',
        classSaveKey ? 'Placements ' + count : 'Import to count placements',
      ]
        .filter(Boolean)
        .join(' · '),
    })
  }
  if (metric) list.sort((a, b) => b.value - a.value)
  const matches = list.filter(
    (e) =>
      (missing || metric || !category || category === e.kind) &&
      [e.name, e.id, e.description].join(' ').toLowerCase().includes(q),
  )
  const root = $('entries')
  root.replaceChildren()
  if (!matches.length) add(root, 'p', 'No matches in loaded catalogs.')
  for (const e of matches.slice(0, pageSize)) {
    const card = add(root, 'article', '')
    add(card, 'small', e.kind + ' · ' + e.id)
    add(card, 'h3', e.name)
    add(card, 'p', e.description)
  }
  $('more').hidden = matches.length <= pageSize
}
$('priority').append(...metrics.map((k) => new Option(k, k)))
for (const key of ['priority', 'missing', 'kind', 'query'])
  $(key).oninput = () => {
    pageSize = 40
    guideView()
  }
$('reloadGuide').onclick = () => {
  if (!catalog.size) sync()
  loadGuide()
}
$('more').onclick = () => {
  pageSize += 40
  guideView()
}

// Scan on demand so normal household imports do not decompress every past cat.
const pastNames = new Map()
$('scan').onclick = async () => {
  const root = $('memorial'),
    file = importedFile
  if (!file) {
    root.textContent = 'Import a save first.'
    return
  }
  $('scan').disabled = true
  root.textContent = 'Checking records…'
  let db,
    stmt,
    skipped = 0,
    total = 0
  const deaths = []
  try {
    db = await openSave(file)
    stmt = db.prepare('SELECT key,data FROM cats')
    while (stmt.step()) {
      if (++total % 100 === 0)
        await new Promise((resolve) => setTimeout(resolve, 0))
      if (file !== importedFile) return
      const [id, raw] = stmt.get()
      try {
        const b = unpackCat(raw),
          v = new DataView(b.buffer)
        const n = Number(v.getBigUint64(12, true))
        if (n > 256) throw Error()
        const p = 20 + 2 * n
        const flags = v.getUint32(
          p + 16 + Number(v.getBigUint64(p, true)),
          true,
        )
        const name = new TextDecoder('utf-16le').decode(b.subarray(20, p))
        if (name) pastNames.set(id, name)
        if (flags & 32)
          deaths.push(
            labelFor(id) +
              (flags & 262144 ? ' · battle' : flags & 1024 ? ' · old age' : ''),
          )
      } catch {
        skipped++
      }
    }
    if (file !== importedFile) return
    root.textContent =
      deaths.length + ' death flags · ' + skipped + ' unreadable records'
    for (const death of deaths) add(root, 'p', death)
  } catch {
    if (file === importedFile) root.textContent = 'Historical scan failed.'
  } finally {
    stmt?.free()
    db?.close()
    $('scan').disabled = false
  }
}
