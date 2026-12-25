var Parser = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // entry.ts
  var entry_exports = {};
  __export(entry_exports, {
    buildAbilitySlots: () => buildAbilitySlots,
    detectNameEndAndSex: () => detectNameEndAndSex,
    findBirthdayInfo: () => findBirthdayInfo,
    findPrimaryAbilityRun: () => findPrimaryAbilityRun,
    findStats: () => findStats,
    mutationCount: () => mutationCount,
    parseEquipmentSlots: () => parseEquipmentSlots,
    parseMutationTable: () => parseMutationTable,
    parseU64Run: () => parseU64Run,
    parseU64TierEntries: () => parseU64TierEntries,
    readCurrentDay: () => readCurrentDay,
    readStatusFlags: () => readStatusFlags
  });

  // types/save.ts
  var SEX_MAP = {
    0: "Male",
    1: "Female",
    2: "Ditto"
  };
  function arrayToStats(arr) {
    return {
      str: arr[0] ?? 1,
      dex: arr[1] ?? 1,
      con: arr[2] ?? 1,
      int: arr[3] ?? 1,
      spd: arr[4] ?? 1,
      cha: arr[5] ?? 1,
      luck: arr[6] ?? 1
    };
  }
  var MUT_SLOT_INFO = {
    1: { label: "Body", category: "body" },
    2: { label: "Head", category: "head" },
    3: { label: "Tail", category: "tail" },
    4: { label: "RearLeg_L", category: "legs" },
    5: { label: "RearLeg_R", category: "legs" },
    6: { label: "FrontLeg_L", category: "legs" },
    7: { label: "FrontLeg_R", category: "legs" },
    8: { label: "Eye_L", category: "eyes" },
    9: { label: "Eye_R", category: "eyes" },
    10: { label: "Brow_L", category: "eyebrows" },
    11: { label: "Brow_R", category: "eyebrows" },
    12: { label: "Ear_L", category: "ears" },
    13: { label: "Ear_R", category: "ears" },
    14: { label: "Mouth", category: "mouth" }
  };

  // utils/binary.ts
  var decoder = new TextDecoder("utf-16le");
  var asciiDecoder = new TextDecoder("ascii");
  function u16LE(buf, off) {
    return buf[off] | buf[off + 1] << 8;
  }
  function u32LE(buf, off) {
    return (buf[off] | buf[off + 1] << 8 | buf[off + 2] << 16 | buf[off + 3] << 24 >>> 0) >>> 0;
  }
  function u64LE(buf, off) {
    const lo = BigInt(u32LE(buf, off));
    const hi = BigInt(u32LE(buf, off + 4));
    return lo | hi << 32n;
  }
  function i64LE(buf, off) {
    const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    return view.getBigInt64(off, true);
  }
  function f32LE(buf, off) {
    const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    return view.getFloat32(off, true);
  }
  function readUtf16LE(buf, off, codeUnits) {
    const slice = buf.slice(off, off + codeUnits * 2);
    return decoder.decode(slice).replace(/\0+$/, "");
  }
  function readAscii(buf, off, len) {
    const slice = buf.slice(off, off + len);
    return asciiDecoder.decode(slice);
  }
  function isAsciiIdent(buf, off, len) {
    if (len <= 0) return false;
    for (let i = 0; i < len; i++) {
      const c = buf[off + i];
      if (c < 32 || c >= 127) return false;
      if (c === 0) return false;
    }
    try {
      const s = readAscii(buf, off, len);
      return /^[A-Za-z_][A-Za-z0-9_]*$/.test(s);
    } catch {
      return false;
    }
  }
  function findBytes(haystack, needle, start = 0) {
    const hLen = haystack.length;
    const nLen = needle.length;
    if (nLen === 0) return start;
    const end = hLen - nLen;
    outer:
      for (let i = start; i <= end; i++) {
        for (let j = 0; j < nLen; j++) {
          if (haystack[i + j] !== needle[j]) continue outer;
        }
        return i;
      }
    return -1;
  }

  // utils/parse/stats.ts
  function readLevelBonuses(view, off, n) {
    if (off + 28 > n) return null;
    const vals = [];
    for (let i = 0; i < 7; i++) {
      const v = view.getInt32(off + i * 4, true);
      if (v < -10 || v > 50) return null;
      vals.push(v);
    }
    return {
      str: vals[0],
      dex: vals[1],
      con: vals[2],
      int: vals[3],
      spd: vals[4],
      cha: vals[5],
      luck: vals[6]
    };
  }
  function hasCombatState(dec, statsOff) {
    const csOff = statsOff + 84;
    if (csOff + 13 > dec.length) return false;
    const statusLen = u32LE(dec, csOff);
    const statusLenHi = u32LE(dec, csOff + 4);
    if (statusLenHi !== 0 || statusLen === 0 || statusLen > 64) return false;
    const strStart = csOff + 8;
    if (strStart + statusLen + 4 > dec.length) return false;
    for (let i = 0; i < statusLen; i++) {
      const c = dec[strStart + i];
      if (c < 32 || c >= 127) return false;
    }
    return true;
  }
  function findStats(dec, expectedOff = 460, window = 320) {
    const n = dec.length;
    if (n < 28) return { stats: null, levelBonuses: null, offset: null };
    const view = new DataView(dec.buffer, dec.byteOffset, dec.byteLength);
    const candidates = [];
    const lo = Math.max(0, expectedOff - window);
    const hi = Math.min(n - 28, expectedOff + window);
    for (let off = lo; off <= hi; off++) {
      let valid = true;
      const vals = [];
      for (let i = 0; i < 7; i++) {
        const v = view.getInt32(off + i * 4, true);
        if (v < 1 || v > 10) {
          valid = false;
          break;
        }
        vals.push(v);
      }
      if (!valid) continue;
      const dist = Math.abs(off - expectedOff);
      const s = vals.reduce((a, b) => a + b, 0);
      const score = 1e3 - dist + s * 0.1;
      candidates.push({ off, vals, score });
    }
    if (candidates.length === 0) return { stats: null, levelBonuses: null, offset: null };
    candidates.sort((a, b) => b.score - a.score);
    let best = candidates[0];
    if (!hasCombatState(dec, best.off)) {
      const withCombat = candidates.find((c) => hasCombatState(dec, c.off));
      if (!withCombat) return { stats: null, levelBonuses: null, offset: null };
      best = withCombat;
    }
    const levelBonuses = readLevelBonuses(view, best.off + 28, n);
    return { stats: arrayToStats(best.vals), levelBonuses, offset: best.off };
  }

  // utils/parse/catMeta.ts
  function detectNameEndAndSex(dec) {
    let best = null;
    for (const offLen of [12, 16]) {
      if (offLen + 4 > dec.length) continue;
      const nl = u32LE(dec, offLen);
      if (nl > 128) continue;
      const start = 20;
      const end = start + nl * 2;
      if (end > dec.length) continue;
      const name = readUtf16LE(dec, start, nl);
      let sex = "Unknown";
      let score = 0;
      const offA = end + 8;
      const offB = end + 12;
      if (offB + 2 <= dec.length) {
        const a = u16LE(dec, offA);
        const b = u16LE(dec, offB);
        if (a === b && a in SEX_MAP) {
          sex = SEX_MAP[a];
          score += 4;
        } else if (a in SEX_MAP || b in SEX_MAP) {
          sex = SEX_MAP[a] ?? SEX_MAP[b] ?? "Unknown";
          score += 2;
        }
      }
      if (name) score += 1;
      if (best === null || score > best.score) {
        best = { score, nameLen: nl, nameEndRaw: end, name, sex };
      }
    }
    if (!best) {
      return { nameLen: 0, nameEndRaw: 20, name: "", sex: "Unknown" };
    }
    return { nameLen: best.nameLen, nameEndRaw: best.nameEndRaw, name: best.name, sex: best.sex };
  }
  function readStatusFlags(dec, nameEndRaw) {
    const flagsOff = nameEndRaw + 16;
    if (flagsOff + 2 > dec.length) {
      return { raw: -1, offset: flagsOff, retired: false, dead: false, donated: false };
    }
    const flags = u16LE(dec, flagsOff);
    return {
      raw: flags,
      offset: flagsOff,
      retired: !!(flags & 2),
      dead: !!(flags & 32),
      donated: !!(flags & 16384)
    };
  }

  // utils/parse/abilities.ts
  var IDENT_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;
  function parseU64Run(dec, start, maxLen = 96, maxItems = 64) {
    const items = [];
    let i = start;
    const n = dec.length;
    for (let count = 0; count < maxItems; count++) {
      if (i + 8 > n) break;
      const ln = Number(u64LE(dec, i));
      if (ln <= 0 || ln > maxLen || i + 8 + ln > n) break;
      if (!isAsciiIdent(dec, i + 8, ln)) break;
      const s = readAscii(dec, i + 8, ln);
      if (!IDENT_RE.test(s)) break;
      items.push({ offset: i, byteLength: ln, value: s });
      i += 8 + ln;
    }
    return { items, end: i };
  }
  function parseU64TierEntries(dec, startOff, count = 3, maxLen = 96) {
    const out = [];
    let o = startOff;
    const n = dec.length;
    for (let i = 0; i < count; i++) {
      if (o + 8 > n) break;
      const ln = Number(u64LE(dec, o));
      if (ln <= 0 || ln > maxLen || o + 8 + ln + 4 > n) break;
      if (!isAsciiIdent(dec, o + 8, ln)) break;
      const s = readAscii(dec, o + 8, ln);
      const tier = u32LE(dec, o + 8 + ln);
      if (tier <= 0 || tier > 50) break;
      out.push({ offset: o, byteLength: ln, value: s, tier });
      o = o + 8 + ln + 4;
    }
    return out;
  }
  function findPrimaryAbilityRun(dec) {
    const n = dec.length;
    for (let start = 0; start < n - 32; start++) {
      const { items, end } = parseU64Run(dec, start, 96, 32);
      if (items.length < 11) continue;
      if (items[0].value !== "DefaultMove") continue;
      if (end + 4 > n) continue;
      const p1Tier = u32LE(dec, end);
      if (p1Tier <= 0 || p1Tier > 50) continue;
      const tail = parseU64TierEntries(dec, end + 4, 3, 96);
      if (tail.length !== 3) continue;
      return { runItems: items, runEnd: end, passive1Tier: p1Tier, tailEntries: tail };
    }
    return null;
  }
  function buildAbilitySlots(dec) {
    const result = findPrimaryAbilityRun(dec);
    if (!result) return [];
    const { runItems, runEnd, passive1Tier, tailEntries } = result;
    const runStart = runItems[0].offset;
    const slots = [];
    const activeLabels = ["Active1 (DefaultMove)", "Active2 (BasicAttack)", "Active3", "Active4", "Active5", "Active6"];
    for (let i = 0; i < 6 && i < runItems.length; i++) {
      slots.push({
        label: activeLabels[i],
        kind: "u64run",
        abilityId: runItems[i].value,
        runStart,
        runEnd,
        runIndex: i
      });
    }
    if (runItems.length > 10) {
      slots.push({
        label: "Passive1",
        kind: "u64run",
        abilityId: runItems[10].value,
        tier: passive1Tier,
        runStart,
        runEnd,
        runIndex: 10
      });
    }
    const tailLabels = ["Passive2", "Disorder1", "Disorder2"];
    for (let i = 0; i < tailEntries.length; i++) {
      const entry = tailEntries[i];
      slots.push({
        label: tailLabels[i],
        kind: "u64tier",
        abilityId: entry.value,
        tier: entry.tier,
        recordOffset: entry.offset,
        byteLength: entry.byteLength
      });
    }
    return slots;
  }

  // utils/parse/birthday.ts
  function findBirthdayInfo(dec, currentDay) {
    const n = dec.length;
    if (n < 64) return { className: "", level: null, levelOffset: null, birthdayDay: null, birthdayOffset: null };
    const AGE_CAP = 5e5;
    function accept(bday) {
      if (currentDay == null) return true;
      const age = currentDay - bday;
      return age >= 0 && age <= AGE_CAP;
    }
    function scanRange(start, end) {
      let best = null;
      for (let off = start; off < Math.max(start, end - 8); off++) {
        if (off + 8 > n) break;
        const ln = Number(u64LE(dec, off));
        if (ln < 3 || ln > 64) continue;
        const strOff = off + 8;
        const strEnd = strOff + ln;
        const bdayOff = strEnd + 12;
        if (bdayOff + 16 > n) continue;
        if (!isAsciiIdent(dec, strOff, ln)) continue;
        const bday = Number(i64LE(dec, bdayOff));
        const sentinel = i64LE(dec, bdayOff + 8);
        if (sentinel !== -1n) continue;
        if (!accept(bday)) continue;
        const cls = readAscii(dec, strOff, ln);
        const levelOffset = strEnd;
        const level = strEnd + 4 <= n ? u32LE(dec, levelOffset) : null;
        const cand = { className: cls, level: level ?? null, levelOffset, birthdayDay: bday, birthdayOffset: bdayOff };
        if (best === null || bdayOff > best.birthdayOffset) {
          best = cand;
        }
      }
      return best;
    }
    const tail = 2048;
    const found = scanRange(Math.max(0, n - tail), n);
    if (found) return found;
    const full = scanRange(0, n);
    if (full) return full;
    return { className: "", level: null, levelOffset: null, birthdayDay: null, birthdayOffset: null };
  }

  // utils/parse/mutations.ts
  var MUT_TABLE_SIZE = 16 + 14 * 20;
  function findMutationTable(dec) {
    const n = dec.length;
    if (n < MUT_TABLE_SIZE) return null;
    let bestScore = -1;
    let bestOff = null;
    for (let base = 0; base <= n - MUT_TABLE_SIZE; base++) {
      const s = f32LE(dec, base);
      const coat = u32LE(dec, base + 4);
      const t1 = u32LE(dec, base + 8);
      const t2 = u32LE(dec, base + 12);
      if (s < 0.05 || s > 20) continue;
      if (coat === 0 || coat > 2e4) continue;
      if (t1 > 500) continue;
      if (t2 !== 4294967295 && t2 > 5e3) continue;
      let ok = 0;
      for (let i = 0; i < 14; i++) {
        const off = base + 16 + i * 20;
        const c = u32LE(dec, off + 4);
        if (c === coat || c === 0) ok++;
      }
      if (ok < 10) continue;
      const score = ok * 1e3 + base;
      if (score > bestScore) {
        bestScore = score;
        bestOff = base;
      }
    }
    return bestOff;
  }
  function parseMutationTable(dec) {
    const base = findMutationTable(dec);
    if (base === null) {
      return { baseOffset: null, coatId: null, coatOffset: null, slots: [] };
    }
    const coatOff = base + 4;
    const coatId = u32LE(dec, coatOff);
    const slots = [];
    for (let i = 0; i < 14; i++) {
      const off = base + 16 + i * 20;
      const slotIndex = i + 1;
      const info = MUT_SLOT_INFO[slotIndex];
      slots.push({
        slotIndex,
        label: info.label,
        category: info.category,
        slotId: u32LE(dec, off),
        offset: off
      });
    }
    return { baseOffset: base, coatId, coatOffset: coatOff, slots };
  }
  function mutationCount(coatId, slots) {
    let c = 0;
    if (coatId !== null && coatId >= 300) c++;
    for (const s of slots) {
      if (s.slotId >= 300) c++;
    }
    return c;
  }

  // utils/parse/equipment.ts
  var EQUIP_HDR_PAT = new Uint8Array([1, 0, 0, 0, 5, 0, 0, 0]);
  var EMPTY_MARKER = new Uint8Array([0, 5, 0, 0, 0]);
  function sliceBytesEqual(a, aOff, b, len) {
    for (let i = 0; i < len; i++) {
      if (a[aOff + i] !== b[i]) return false;
    }
    return true;
  }
  function readItemString(dec, u64Off, maxLen = 128) {
    if (u64Off + 8 > dec.length) return null;
    const ln = Number(u64LE(dec, u64Off));
    if (ln > 0 && ln <= maxLen && u64Off + 8 + ln <= dec.length && isAsciiIdent(dec, u64Off + 8, ln)) {
      return { id: readAscii(dec, u64Off + 8, ln), len: ln };
    }
    const strStart = u64Off + 8;
    let end = strStart;
    while (end < dec.length && end < strStart + maxLen && dec[end] !== 0) end++;
    const ntLen = end - strStart;
    if (ntLen > 0 && isAsciiIdent(dec, strStart, ntLen)) {
      return { id: readAscii(dec, strStart, ntLen), len: ntLen };
    }
    return null;
  }
  function findSlotBoundary(dec, searchStart, maxSearch = 800) {
    const n = dec.length;
    const end = Math.min(n - 6, searchStart + maxSearch);
    for (let p = searchStart; p < end; p++) {
      if (dec[p] === 255 && dec[p + 2] === 5 && dec[p + 3] === 0 && dec[p + 4] === 0 && dec[p + 5] === 0) {
        return p + 6;
      }
    }
    return null;
  }
  function findLastSlotBoundary(dec, searchStart, maxSearch = 1400) {
    const n = dec.length;
    const end = Math.min(n - 10, searchStart + maxSearch);
    for (let p = searchStart; p < end; p++) {
      if (dec[p] !== 255) continue;
      const tag = dec[p + 1];
      if (tag > 3) continue;
      if (p + 10 > n) continue;
      const ln = Number(u64LE(dec, p + 2));
      if (ln > 0 && ln <= 32 && p + 10 + ln <= n && isAsciiIdent(dec, p + 10, ln)) {
        return p + 1;
      }
      let e = p + 10;
      while (e < n && e < p + 42 && dec[e] >= 32 && dec[e] < 127) e++;
      const ntLen = e - (p + 10);
      if (ntLen >= 2 && ntLen <= 32 && isAsciiIdent(dec, p + 10, ntLen)) {
        return p + 1;
      }
    }
    return null;
  }
  function tryParseSlotsFromHeader(dec, hdr) {
    let pos = hdr + 8;
    const slots = [];
    for (let bslot = 0; bslot < 4; bslot++) {
      if (pos + 5 <= dec.length && sliceBytesEqual(dec, pos, EMPTY_MARKER, 5)) {
        slots.push({ blobSlot: bslot, start: pos, end: pos + 5, itemId: null, implicitEmpty: false });
        pos += 5;
        continue;
      }
      if (pos >= dec.length || dec[pos] !== 1) return null;
      const item = readItemString(dec, pos + 1);
      if (!item) return null;
      const nxt = findSlotBoundary(dec, pos + 9 + item.len);
      if (nxt === null) return null;
      slots.push({ blobSlot: bslot, start: pos, end: nxt, itemId: item.id, implicitEmpty: false });
      pos = nxt;
    }
    if (pos + 5 <= dec.length && sliceBytesEqual(dec, pos, EMPTY_MARKER, 5)) {
      slots.push({ blobSlot: 4, start: pos, end: pos + 5, itemId: null, implicitEmpty: false });
      return slots;
    }
    if (pos < dec.length && dec[pos] === 1) {
      const item = readItemString(dec, pos + 1);
      if (!item) return null;
      const nxt = findLastSlotBoundary(dec, pos + 9 + item.len);
      if (nxt === null) return null;
      slots.push({ blobSlot: 4, start: pos, end: nxt, itemId: item.id, implicitEmpty: false });
      return slots;
    }
    if (pos + 9 <= dec.length && dec[pos] <= 3) {
      const ln = Number(u64LE(dec, pos + 1));
      if (ln > 0 && ln <= 32 && pos + 9 + ln <= dec.length && isAsciiIdent(dec, pos + 9, ln)) {
        slots.push({ blobSlot: 4, start: pos, end: pos, itemId: null, implicitEmpty: true });
        return slots;
      }
      let e = pos + 9;
      while (e < dec.length && e < pos + 41 && dec[e] >= 32 && dec[e] < 127) e++;
      const ntLen = e - (pos + 9);
      if (ntLen >= 2 && ntLen <= 32 && isAsciiIdent(dec, pos + 9, ntLen)) {
        slots.push({ blobSlot: 4, start: pos, end: pos, itemId: null, implicitEmpty: true });
        return slots;
      }
    }
    return null;
  }
  function parseEquipmentSlots(dec) {
    let searchStart = 0;
    while (true) {
      const hdr = findBytes(dec, EQUIP_HDR_PAT, searchStart);
      if (hdr < 0) return null;
      const result = tryParseSlotsFromHeader(dec, hdr);
      if (result !== null) return result;
      searchStart = hdr + 1;
    }
  }

  // utils/parse/properties.ts
  function decodePropertiesInt(blob) {
    if (!blob || blob.length === 0) return null;
    try {
      const s = new TextDecoder("ascii").decode(blob).replace(/\0/g, "").trim();
      if (/^\d+$/.test(s)) {
        const v = parseInt(s);
        return v >= 0 ? v : null;
      }
    } catch {
    }
    const candidates = [];
    if (blob.length >= 4) candidates.push(u32LE(blob, 0));
    if (blob.length >= 8) candidates.push(Number(u64LE(blob, 0)));
    for (const v of candidates) {
      if (v >= 0 && v <= 1e7) return v;
    }
    return candidates.length > 0 ? candidates[0] : null;
  }
  function readCurrentDay(db) {
    for (const col of ["data", "value"]) {
      try {
        const stmt = db.prepare(`SELECT ${col} FROM properties WHERE key=?`);
        stmt.bind(["current_day"]);
        if (stmt.step()) {
          const row = stmt.get();
          stmt.free();
          const v = row[0];
          if (v === null || v === void 0) continue;
          if (typeof v === "number") {
            return Number.isInteger(v) && v >= 0 ? v : null;
          }
          if (typeof v === "string") {
            const s = v.replace(/\0/g, "").trim();
            if (/^\d+$/.test(s)) return parseInt(s);
            continue;
          }
          if (v instanceof Uint8Array) {
            return decodePropertiesInt(v);
          }
          try {
            const iv = Number(v);
            return iv >= 0 && Number.isInteger(iv) ? iv : null;
          } catch {
            continue;
          }
        }
        stmt.free();
      } catch {
        continue;
      }
    }
    return null;
  }
  return __toCommonJS(entry_exports);
})();
