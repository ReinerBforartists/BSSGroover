// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Reiner Prokein
// Note editor velocities: the lane below the piano roll and the Velocity box of the sidebar.

/** Renders the velocity lane: one .seq-vel-bar per note at noteRectAt().x.
 *  velOverride = optional map(noteId -> vel) for the live gesture preview;
 *  notes without an entry keep the committed vel (notesOf). */
function neRenderVelocityLane(velOverride, rampOverride) {
  const lane = document.getElementById('seqVelLane');
  if (!lane) return;
  const barsEl = lane.querySelector('.seq-vel-bars');
  if (!barsEl) return;
  while (barsEl.firstChild) barsEl.removeChild(barsEl.firstChild);
  if (!sequence || sequence.length === 0) return;
  const geom = neCurrentGeometry();
  if (!geom) return;   // hidden tab: no geometry — lane stays empty
  const swing = neSwingFraction();
  const laneH = NE_VEL_LANE_H - NE_VEL_PAD;
  // selected notes last, so their bars lie on top of the other bars of a chord
  const bars = notesOf(sequence).sort((a, b) => neSelection.has(a.id) - neSelection.has(b.id));
  // With a ramp the bars show what sounds; a thin mark keeps the stored velocity.
  const block = (typeof findOpenBlock === 'function') ? findOpenBlock() : null;
  const ramp = rampOverride || (block && block.ramp);
  let sounding = null;
  if (ramp && typeof blockRampSteps === 'function') {
    let steps = sequence;
    if (velOverride) velOverride.forEach((v, id) => { steps = setVelocity(steps, [id], v); });
    sounding = new Map(notesOf(blockRampSteps(steps, { ramp })).map((n) => [n.id, n.vel]));
  }
  for (const n of bars) {
    const r = noteRectAt(sequence, n.id, geom, swing);
    if (!r) continue;
    const el = document.createElement('div');
    el.className = 'seq-vel-bar' + (neSelection.has(n.id) ? ' selected' : '');
    let v = n.vel;
    if (velOverride && typeof velOverride.get === 'function' && velOverride.has(n.id)) v = velOverride.get(n.id);
    el.style.left = r.x + 'px';
    el.style.width = velBarWidth(r.w) + 'px';
    const shown = (sounding && sounding.has(n.id)) ? sounding.get(n.id) : v;
    el.style.height = velBarHeight(shown, laneH) + 'px';
    barsEl.appendChild(el);
    if (sounding) {
      const mark = document.createElement('div');
      mark.className = 'seq-vel-stored';
      mark.style.left = (r.x - 5) + 'px';
      mark.style.width = '11px';
      mark.style.bottom = (velBarHeight(v, laneH) + 3) + 'px';   // 4 px lane padding, 2 px mark
      barsEl.appendChild(mark);
    }
  }
}

/** Velocity at the pointer: y is measured from the lane top, the bars grow from the baseline. */
function neVelAt(lane, e) {
  const rect = uiRect(lane);
  return velLaneYToVelocity(rect.height - NE_VEL_PAD - (uiY(e) - rect.top), NE_VEL_LANE_H - NE_VEL_PAD);
}

/** Gives the nearest bar the velocity of the pointer height, once per gesture and bar. */
function neVelPaint(lane, drag, e, x) {
  const nb = velNearestBar(sequence, x, drag.geom, drag.swing, undefined, neSelection);
  if (nb === null || drag.touched.has(nb)) return;
  drag.preview.set(nb, neVelAt(lane, e));
  drag.touched.add(nb);
  neRenderVelocityLane(drag.preview);
}

/** Gesture state of a press in the lane, or null:
 *  { mode: 'empty'|'paint'|'drag', sx, sy, lx, moved, geom, swing, downVel, noteId, selIds, origVels, touched, preview } */
function neVelStartDrag(lane, e) {
  if (e.button !== 0) return null;
  if (!sequence || sequence.length === 0) return null;
  const rect = uiRect(lane);
  if (!(rect.width > 0)) return null;
  const x = uiX(e) - rect.left;
  const geom = neCurrentGeometry();
  if (!geom) return null;
  const swing = neSwingFraction();
  const drag = { mode: 'empty', sx: uiX(e), sy: uiY(e), lx: x, moved: false, geom, swing, downVel: neVelAt(lane, e),
                 noteId: null, selIds: null, origVels: null, touched: new Set(), preview: new Map() };
  if (e.ctrlKey || e.metaKey) {   // Ctrl+drag = paint over the nearest bars
    drag.mode = 'paint';
    neVelPaint(lane, drag, e, x);
    return drag;
  }
  const hit = velHitTest(sequence, x, geom, swing, neSelection);
  if (hit !== null) {
    drag.mode = 'drag';
    drag.noteId = hit;
    drag.selIds = neSelection.has(hit) ? Array.from(neSelection) : [hit];
    drag.origVels = new Map(notesOf(sequence).map((n) => [n.id, n.vel]));
  }
  return drag;
}

/** Pointer move in the lane: painting, or the same change for every dragged bar. */
function neVelDragMove(lane, drag, e) {
  if (!drag.moved && (Math.abs(uiX(e) - drag.sx) > NE_DRAG_THRESHOLD_PX || Math.abs(uiY(e) - drag.sy) > NE_DRAG_THRESHOLD_PX)) {
    drag.moved = true;
    try { lane.setPointerCapture(e.pointerId); } catch (_) {}
  }
  if (!drag.moved) return;
  if (drag.mode === 'paint') {
    neVelPaint(lane, drag, e, uiX(e) - uiRect(lane).left);
  } else if (drag.mode === 'drag') {
    const delta = neVelAt(lane, e) - drag.downVel;
    for (const id of drag.selIds) {
      const old = drag.origVels.get(id);
      if (old !== undefined) drag.preview.set(id, Math.max(1, Math.min(127, Math.round(old + delta))));
    }
    neRenderVelocityLane(drag.preview);
  }
}

/** Click on a bar without drag: select it (Shift toggles; Ctrl/Meta is the paint modifier). */
function neVelClickSelect(d, e) {
  const geom = d.geom || neCurrentGeometry();
  if (!geom) return;
  const swing = (d.swing !== undefined) ? d.swing : neSwingFraction();
  const hit = velHitTest(sequence, d.lx, geom, swing, neSelection);
  if (hit !== null) {
    const next = new Set(neSelection);
    if (e && e.shiftKey) { if (next.has(hit)) next.delete(hit); else next.add(hit); }
    else { next.clear(); next.add(hit); }
    neSelection = next;
  }
  neRenderHighlight();   // also re-renders the lane (selected class)
}

/** Commits the previewed velocities of the notes in `ids` that differ from `before`: exactly one commit per gesture. */
function neVelCommit(ids, preview, before) {
  let newSteps = sequence;
  try {
    for (const id of ids) {
      const v = preview.get(id);
      if (v !== undefined && (!before || v !== before.get(id))) newSteps = setVelocity(newSteps, [id], v);
    }
  } catch (err) {
    console.error('neInitVelocityLane: Geste verworfen', err);
    neRenderVelocityLane();
    return;
  }
  if (newSteps !== sequence) neCommitSteps(newSteps);
  else neRenderHighlight();
}

/** Release in the lane; commit = false for a cancelled gesture. */
function neVelFinishDrag(d, e, commit) {
  if (!sequence || sequence.length === 0 || d.mode === 'empty') { neRenderHighlight(); return; }
  if (d.mode === 'drag' && !d.moved) { neVelClickSelect(d, e); return; }
  const changed = d.mode === 'paint' ? d.touched : d.preview;
  if (!commit || changed.size === 0) { neRenderVelocityLane(); return; }
  if (d.mode === 'paint') neVelCommit(d.touched, d.preview, null);
  else neVelCommit(d.selIds, d.preview, d.origVels);
}

/** Pointer handlers of the velocity lane (#seqVelLane); semantics in the section comment above neRenderVelocityLane(). */
function neInitVelocityLane() {
  const lane = document.getElementById('seqVelLane');
  if (!lane || lane._velAttached) return;
  lane._velAttached = true;

  let drag = null;
  lane.addEventListener('pointerdown', (e) => { drag = neVelStartDrag(lane, e) || drag; });
  lane.addEventListener('pointermove', (e) => { if (drag) neVelDragMove(lane, drag, e); });
  const finish = (e, commit) => {
    if (!drag) return;
    const d = drag;
    drag = null;
    neVelFinishDrag(d, e, commit);
  };
  lane.addEventListener('pointerup', (e) => finish(e, true));
  lane.addEventListener('pointercancel', (e) => finish(e, false));
}

// =========================================================
// Snap: #snapSelect affects later gestures only.
// =========================================================

// ---- Velocity panel: Vel / Dyn / Rnd act on the selection, Ramp on the block. ----
let neVelBase = null;   // { key, vel: Map(id -> velocity), noise: Map(id -> -1..1), done: JSON of the last applied velocities }
let neVelApplying = false;

function neVelPanelSync(sel) {
  if (neVelApplying) return;   // a commit renders with an empty selection in between: the base stays
  const el = (id) => document.getElementById(id);
  const b = (typeof findOpenBlock === 'function') ? findOpenBlock() : null;
  neRampSync(b);
  const key = (b ? b.id : '') + ':' + sel.map((n) => n.id).join(',');
  const now = JSON.stringify(sel.map((n) => n.vel));
  if (!neVelBase || neVelBase.key !== key || neVelBase.done !== now) {   // other selection, or changed elsewhere
    neVelBase = { key, vel: new Map(sel.map((n) => [n.id, n.vel])), noise: new Map(sel.map((n) => [n.id, Math.random() * 2 - 1])), done: now };
    ['velShift', 'velDyn', 'velRnd'].forEach((id) => { if (el(id)) el(id).value = '0'; if (el(id + 'Val')) el(id + 'Val').textContent = '0'; });
  }
  ['velShift', 'velDyn', 'velRnd'].forEach((id) => { if (el(id)) el(id).disabled = !sel.length; });
}

/** Map(id -> velocity) of the selection for the current slider positions, or null. */
function neVelPanelValues() {
  if (!neVelBase || !neVelBase.vel.size) return null;
  const num = (id) => { const e = document.getElementById(id); return e ? +e.value || 0 : 0; };
  const shift = num('velShift'), dyn = num('velDyn') / 100, rnd = num('velRnd') / 100;
  const base = Array.from(neVelBase.vel.values());
  const avg = base.reduce((a, v) => a + v, 0) / base.length;
  const out = new Map();
  neVelBase.vel.forEach((v, id) => {
    const x = avg + (v - avg) * (1 + dyn) + shift + neVelBase.noise.get(id) * rnd * 64;
    out.set(id, Math.max(1, Math.min(127, Math.round(x))));
  });
  return out;
}

function neVelPanelApply() {
  const values = neVelPanelValues();
  if (!values || !sequence || !neSelection.size) return false;
  let next = sequence;
  try { values.forEach((v, id) => { next = setVelocity(next, [id], v); }); } catch (err) { console.error(err); return false; }
  neVelBase.done = JSON.stringify(notesOf(next).filter((n) => neSelection.has(n.id)).map((n) => n.vel));
  const keep = new Set(neSelection);
  neVelApplying = true;
  try { neCommitSteps(next); neSelection = keep; } finally { neVelApplying = false; }
  neRenderHighlight();
  return true;
}

/** Switch and Start/End follow the open block; switched off, the sliders keep their last position. */
function neRampSync(b) {
  const el = (id) => document.getElementById(id);
  const on = el('velRampOn'), r = b && b.ramp;
  if (!on) return;
  on.checked = !!r;
  [['velStart', r && r.from], ['velEnd', r && r.to]].forEach(([id, v]) => {
    const s = el(id);
    if (!s) return;
    s.disabled = !r;
    if (r) s.value = String(v);
    const t = el(id + 'Val');
    if (t) t.textContent = String(s.value);
  });
}

function neRampFromControls() {
  const num = (id) => +document.getElementById(id).value || 0;
  return { from: num('velStart'), to: num('velEnd') };
}

/** Stores the ramp on the open block (one undo step); null = off. The notes are not edited. */
function neSetBlockRamp(ramp) {
  const b = (typeof findOpenBlock === 'function') ? findOpenBlock() : null;
  if (!b || JSON.stringify(ramp) === JSON.stringify(b.ramp || null)) return false;
  const before = (typeof blockUndoSnapshot === 'function') ? blockUndoSnapshot(b) : null;
  if (ramp) b.ramp = ramp; else delete b.ramp;
  if (before && typeof blockUndoPush === 'function') blockUndoPush(b.id, 'Ramp', before, blockUndoSnapshot(b));
  neSaveAndRearm();
  neRampSync(b);
  neRenderVelocityLane();
  return true;
}

function neInitVelPanel() {
  const el = (id) => document.getElementById(id);
  ['velShift', 'velDyn', 'velRnd', 'velStart', 'velEnd'].forEach((id) => {
    const s = el(id);
    if (!s || !s.addEventListener) return;
    const isRamp = id === 'velStart' || id === 'velEnd';
    s.addEventListener('input', () => {
      const t = el(id + 'Val');
      if (t) t.textContent = String(s.value);
      if (isRamp) neRenderVelocityLane(null, neRampFromControls());   // preview
      else { const v = neVelPanelValues(); if (v) neRenderVelocityLane(v); }
    });
    s.addEventListener('change', () => { try { if (isRamp) neSetBlockRamp(neRampFromControls()); else neVelPanelApply(); } catch (err) { console.error(err); } });
  });
  const on = el('velRampOn');
  if (on && on.addEventListener) on.addEventListener('change', () => { try { neSetBlockRamp(on.checked ? neRampFromControls() : null); } catch (err) { console.error(err); } });
}
