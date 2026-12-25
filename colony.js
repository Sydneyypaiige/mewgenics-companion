// Read-only v1.1 layout adapted from MewTree (see vendor/mewtree-LICENSE).
const stats = ['STR','DEX','CON','INT','SPD','CHA','LUCK']
const parts = 'body head tail leg1 leg2 arm1 arm2 lefteye righteye lefteyebrow righteyebrow leftear rightear mouth'.split(' ')
const classOf = c => manualClasses.get(c.id) || c.detected || 'Collarless'
let family = new Map()
function profile(bytes,day) {
  const v = new DataView(bytes.buffer,bytes.byteOffset,bytes.length)
  let p = 20 + 2 * v.getUint32(12,true)
  function skip() {
    const n = Number(v.getBigUint64(p,true))
    if(n>4096 || p+8+n>bytes.length) throw Error('Invalid field')
    p += 8+n
  }
  skip()
  const sex = v.getInt32(p,true)===v.getInt32(p+4,true) ? ['Male','Female','Ditto'][v.getInt32(p,true)] : null
  p+=16
  skip()
  p+=80
  const mutations = parts.map((part,i)=>({part,id:v.getInt32(p+i*20,true)})).filter(m=>m.id>=300)
  p+=288
  skip()
  p+=8
  const row = offset => stats.map((_,i)=>v.getInt32(p+offset+i*4,true))
  const baseStats=row(0), bonuses=row(28), injuries=row(56)
  if(baseStats.some(n=>n<1 || n>10) || [...bonuses,...injuries].some(n=>Math.abs(n)>100)) throw Error('Unsupported stats')
  p+=84
  skip()
  const dead=v.getUint8(p+4)
  if(dead>1) throw Error('Unsupported status')
  const info=Parser.findBirthdayInfo(bytes,day)
  const detected=Object.keys(classColors).find(k=>k.toLowerCase()===info.className.toLowerCase())
  return {sex,baseStats,bonuses,injuries,dead,mutations,detected,level:info.level,
    age:day!=null && info.birthdayDay!=null ? day-info.birthdayDay : null,
    abilities:Parser.buildAbilitySlots(bytes),gear:Parser.parseEquipmentSlots(bytes)}
}
function readFamily(db) {
  const graph=new Map()
  const b=db.exec("SELECT data FROM files WHERE key='pedigree'")[0]?.values[0][0]
  if(!b || b.length<24) return graph
  const v=new DataView(b.buffer,b.byteOffset,b.length)
  const id=p=>Number(v.getBigInt64(p,true))
  const cap=id(16)+1
  if(cap<1 || 40+33*cap>b.length) return graph
  for(let i=0;i<cap;i++){
    if(b[24+i]>=128) continue
    const p=40+cap+i*32, child=id(p), coi=v.getFloat64(p+24,true)
    if(!Number.isSafeInteger(child)||child<0) continue
    const parents=[id(p+8),id(p+16)].filter(x=>Number.isSafeInteger(x)&&x>=0&&x!==child)
    graph.set(child,{parents,coi:coi>=0&&coi<=1?coi:null})
  }
  return graph
}
function add(root,tag,text){
  const el=document.createElement(tag)
  el.textContent=text
  root.append(el)
  return el
}
function describe(root,c){
  add(root,'small','Experimental save decoding · verify in game. Unknown fields are left blank.')
  add(root,'p',[c.sex||'Sex unknown','Age '+(c.age==null?'—':c.age+' days'),'Level '+(c.level??'—'),'Detected class '+(c.detected||'—')].join(' · '))
  if(!c.baseStats) return
  const table=add(root,'table','')
  for(const [label,row] of [['Stat',stats],['Base',c.baseStats],['Level Δ',c.bonuses],['Injury Δ',c.injuries]]){
    const tr=add(table,'tr','')
    add(tr,'th',label)
    for(const value of row) add(tr,'td',value)
  }
  if(c.dead) add(root,'p','Death flag set')
  for(const a of c.abilities) add(root,'p',a.label+' · '+lookup(a.label.startsWith('Active')?'ability':'passive',a.abilityId)+(a.tier?' · tier '+a.tier:''))
  for(const g of c.gear||[]) if(g.itemId) add(root,'p',['Hat','Glasses','Necklace','Weapon','Trinket'][g.blobSlot]+' · '+lookup('item',g.itemId))
  for(const m of c.mutations) add(root,'p',lookup('mutation',m.part+' '+m.id))
  if(!c.abilities.length || !c.gear) add(root,'small','Some ability or equipment slots unavailable.')
}
function lookup(kind,id){return id}
