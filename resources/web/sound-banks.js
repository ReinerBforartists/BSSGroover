// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
// Imported Synth1 banks: a zip file or a set of .sy1 files becomes one bank, shown as its own group in the Sounds tab.
// A bank keeps the patch texts and is converted on every load. The plugin stores one file per bank, a plain browser uses
// localStorage.
const BANK_SOUNDS = new Map();   // sound name -> {bank, arp}
let _soundBanks = [];            // [{name, patches: [text]}]

/** The files of a zip archive as [{name, data: Uint8Array}], only those that wanted() accepts. */
async function unzipFiles(buffer, wanted) {
  const b = new Uint8Array(buffer), v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let end = b.length - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) --end;
  if (end < 0) throw new Error('This is not a zip file.');
  const out = [];
  let at = v.getUint32(end + 16, true);
  for (let n = v.getUint16(end + 10, true); n > 0; --n) {
    if (v.getUint32(at, true) !== 0x02014b50) throw new Error('The zip file is damaged.');
    const flags = v.getUint16(at + 8, true), method = v.getUint16(at + 10, true), size = v.getUint32(at + 20, true);
    const nameLen = v.getUint16(at + 28, true), local = v.getUint32(at + 42, true);
    const name = new TextDecoder().decode(b.subarray(at + 46, at + 46 + nameLen));
    at += 46 + nameLen + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
    if (!wanted(name)) continue;
    if (flags & 1) throw new Error('The zip file is encrypted.');
    if (method !== 0 && method !== 8) throw new Error('The zip file uses a compression that cannot be read.');
    const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    let data = b.subarray(start, start + size);
    if (method === 8)
      data = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    out.push({ name, data });
  }
  return out;
}

/** The chosen files (File objects) as banks: every zip is one bank, loose patches together are another. */
async function soundBanksFromFiles(files) {
  const isPatch = (n) => /\.sy1$/i.test(n);
  const text = (data) => new TextDecoder('windows-1252').decode(data);
  const byName = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true });
  const bankName = (n) => n.replace(/[\\/:*?"<>|\x00-\x1f]/g, '-').replace(/^[.\s]+|[.\s]+$/g, '').slice(0, 60) || 'Bank';
  const banks = [], loose = [];
  for (const f of files) {
    if (/\.zip$/i.test(f.name)) {
      const patches = (await unzipFiles(await f.arrayBuffer(), isPatch)).sort(byName).map((e) => text(e.data));
      if (patches.length) banks.push({ name: bankName(f.name.slice(0, -4)), patches });
    } else if (isPatch(f.name)) loose.push({ name: f.name, data: new Uint8Array(await f.arrayBuffer()) });
  }
  if (loose.length) {
    const first = loose.sort(byName)[0].name.replace(/\.sy1$/i, '');
    banks.push({ name: bankName(loose.length === 1 ? first : 'Patches ' + first + ' +' + (loose.length - 1)), patches: loose.map((e) => text(e.data)) });
  }
  return banks;
}

/** Range of the slider with this id, so that a converted value is what the control will hold. */
function soundBankRange(id) {
  const el = document.getElementById(id);
  return el && el.type === 'range' && el.min !== '' && el.max !== '' ? [Number(el.min), Number(el.max)] : null;
}

/** Replaces all imported sounds by the given banks and rebuilds the quick-pick list and the Sounds tab. */
function soundBanksLoad(list) {
  const sel = document.getElementById('synthPresetSelect');
  const wanted = (sel && sel.value) || _userSoundAwaited;
  BANK_SOUNDS.forEach((_, n) => { delete SYNTH_PRESETS[n]; delete SYNTH_PRESET_CAT[n]; });
  BANK_SOUNDS.clear();
  if (sel) Array.from(sel.querySelectorAll('[data-bank]')).forEach((o) => o.remove());
  const taken = new Set(Object.keys(SYNTH_PRESETS).map((n) => n.toLowerCase()));
  _soundBanks = (list || []).filter((b) => b && b.name && Array.isArray(b.patches)).sort((a, b) => String(a.name).localeCompare(String(b.name)));
  _soundBanks.forEach((bank) => {
    let group = null;
    if (sel) { group = document.createElement('optgroup'); group.label = bank.name; group.dataset.bank = '1'; }
    bank.patches.forEach((text, i) => {
      const s = window.synth1.convert(text, soundBankRange);
      if (!s) return;
      const base = s.name || 'Patch ' + (i + 1);
      let name = base;
      for (let k = 2; taken.has(name.toLowerCase()); ++k) name = base + ' ' + k;
      taken.add(name.toLowerCase());
      SYNTH_PRESETS[name] = s.p;
      SYNTH_PRESET_CAT[name] = bank.name;
      BANK_SOUNDS.set(name, { bank: bank.name, arp: s.arp });
      if (group) { const o = document.createElement('option'); o.value = name; o.textContent = bank.name + ' · ' + name; group.appendChild(o); }
    });
    if (group) sel.appendChild(group);
  });
  if (sel) sel.value = SYNTH_PRESETS[wanted] ? wanted : '';
  if (SYNTH_PRESETS[wanted]) _userSoundAwaited = '';
  if (window.soundBrowser) window.soundBrowser.refresh();
}

function soundBankStored() {
  try { return JSON.parse(localStorage.getItem('bssgrooverSoundBanks') || '[]'); } catch (_) { return []; }
}
function soundBankStore(list) {
  try { localStorage.setItem('bssgrooverSoundBanks', JSON.stringify(list)); }
  catch (e) { console.error(e); _bssgrooverConfirm('Import Bank', 'The browser storage is full.', 'OK'); return; }
  soundBanksLoad(list);
}
function soundBankWrite(bank) {
  if (userSoundEmbedded()) hostBridge.send('soundBankSave', bank);
  else soundBankStore(soundBankStored().filter((b) => b.name.toLowerCase() !== bank.name.toLowerCase()).concat(bank));
}

async function soundBankImport(files) {
  let banks;
  try { banks = await soundBanksFromFiles(files); }
  catch (e) { await _bssgrooverConfirm('Import Bank', 'Could not read the file: ' + e.message, 'OK'); return; }
  banks = banks.filter((b) => b.patches.some((t) => window.synth1.convert(t)));
  if (!banks.length) { await _bssgrooverConfirm('Import Bank', 'No Synth1 patches found.', 'OK'); return; }
  soundBankFreeNames(banks, _soundBanks).forEach(soundBankWrite);
}

/** An import never replaces a bank: a name that is taken gets a number, a bank that is there already is left out.
    The name is the file the plugin writes, and the banks of the original all number their sounds 001 to 128. */
function soundBankFreeNames(banks, have) {
  const all = have.slice(), out = [];
  for (const bank of banks) {
    const same = JSON.stringify(bank.patches);
    let name = bank.name, hit;
    for (let k = 2; (hit = all.find((b) => b.name.toLowerCase() === name.toLowerCase())); ++k) {
      if (JSON.stringify(hit.patches) === same) break;
      name = bank.name.slice(0, 59 - String(k).length).trim() + ' ' + k;
    }
    if (!hit) { const b = { name, patches: bank.patches }; all.push(b); out.push(b); }
  }
  return out;
}

async function soundBankDelete(name) {
  if (!(await _bssgrooverConfirm('Delete Bank', 'Delete the bank "' + name + '" with all its sounds? Sounds you saved yourself stay.', 'Delete', 'deleteSoundBank'))) return;
  if (userSoundEmbedded()) hostBridge.send('soundBankDelete', { name });
  else soundBankStore(soundBankStored().filter((b) => b.name !== name));
}

(function initSoundBanks() {
  if (typeof document === 'undefined' || !document.getElementById) return;
  if (userSoundEmbedded()) {
    hostBridge.on('soundBanks', (p) => {
      soundBanksLoad(p && p.banks);
      if (p && p.error) _bssgrooverConfirm('Sound Banks', p.error, 'OK');
    });
    hostBridge.send('soundBankList', {});
  } else if (typeof localStorage !== 'undefined') soundBanksLoad(soundBankStored());
})();
