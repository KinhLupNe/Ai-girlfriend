// Stage 2.3l: draws the family tree in Settings > "Người thân" (SVG, no
// library). Layout and the edges each "+" makes come from familyTree.js; the
// person card in the drawer is settings.js's own buildPersonCard.
//
// mountFamilyTree({ wrap, svg, outside, unlinked, warn, drawer, api, buildCard,
//                   refresh, errors, onOwnerEdit }) → { render(doc), openPerson(id) }

import {
  KIND_LABELS,
  LAYOUT,
  genderForKind,
  genderOf,
  layoutTree,
  linkCandidates,
  nodeLines,
  relativeEdges,
  relativeMenu,
  soleParentChildren,
  spouseOf
} from './familyTree.js';

const NS = 'http://www.w3.org/2000/svg';
const STROKE = { m: '#60a5fa', f: '#f472b6', '': '#64748b' };
const PILL_W = 78;
const PILL_H = 22;

function svgEl(tag, attrs = {}, text = '') {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  if (text) el.textContent = text;
  return el;
}

function htmlEl(tag, className = '', text = '') {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text) el.textContent = text;
  return el;
}

function clip(text, max) {
  const t = String(text || '');
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

function personName(doc, id) {
  if (id === 'owner') return 'anh';
  const p = (doc.people || []).find((x) => x.id === id);
  const name = String(p?.displayName || p?.realName || '').trim();
  if (name) return name;
  // An unnamed box is called by its role: "dì", "bác gái".
  const role = p?.relationToOwner && p.relationToOwner.key !== 'acquaintance' ? p.relationToOwner.vi : '';
  return role ? `${role} (chưa đặt tên)` : 'người chưa đặt tên';
}

export function mountFamilyTree(opts) {
  const { wrap, svg, outside, unlinked, warn, drawer, api, buildCard, refresh, errors = {}, onOwnerEdit } = opts;
  let doc = { owner: {}, people: [], relations: [] };
  let lay = null;
  let selected = null;
  let view = { k: 1, tx: 0, ty: 0 };
  let fitted = false;
  let lastCount = 0;
  let drawerState = null; // { mode: 'person', id } | { mode: 'add', anchor, kind }

  const stage = svgEl('g', { class: 'ft-stage' });
  svg.appendChild(stage);

  // ---- pan and zoom ----
  const applyView = () => stage.setAttribute('transform', `translate(${view.tx} ${view.ty}) scale(${view.k})`);

  function fit() {
    if (!lay) return;
    const r = svg.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const k = Math.max(0.2, Math.min(1, (r.width - 20) / lay.width, (r.height - 20) / lay.height));
    view = { k, tx: Math.max(10, (r.width - lay.width * k) / 2), ty: Math.max(10, (r.height - lay.height * k) / 2) };
    applyView();
    fitted = true;
  }

  // The tab may be hidden on first render (size 0): fit once it shows.
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(() => {
      if (!fitted) fit();
    }).observe(svg);
  }

  // In the settings page a plain wheel scrolls the page; Ctrl + wheel (or any
  // wheel once the tree fills the window) zooms.
  svg.addEventListener('wheel', (e) => {
    if (!e.ctrlKey && !wrap.classList.contains('ft-full')) return;
    e.preventDefault();
    const r = svg.getBoundingClientRect();
    const px = e.clientX - r.left;
    const py = e.clientY - r.top;
    const k = Math.min(2.5, Math.max(0.25, view.k * (e.deltaY < 0 ? 1.12 : 1 / 1.12)));
    view.tx = px - ((px - view.tx) * k) / view.k;
    view.ty = py - ((py - view.ty) * k) / view.k;
    view.k = k;
    applyView();
  }, { passive: false });

  let drag = null;
  svg.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.target.closest('.ft-node, .ft-pill')) return;
    drag = { x: e.clientX, y: e.clientY, tx: view.tx, ty: view.ty, moved: false };
    svg.setPointerCapture(e.pointerId);
  });
  svg.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
    view.tx = drag.tx + dx;
    view.ty = drag.ty + dy;
    applyView();
  });
  const endDrag = () => {
    drag = null;
  };
  svg.addEventListener('pointercancel', endDrag);
  svg.addEventListener('lostpointercapture', endDrag);
  svg.addEventListener('pointerup', () => {
    if (drag && !drag.moved && selected) {
      selected = null;
      draw();
    }
    drag = null;
  });

  // ---- drawing ----
  function nodeById(id) {
    return lay.nodes.find((n) => n.id === id);
  }

  function coupleJoin(a, b) {
    // Where the line from a couple to their children starts.
    const [l, r] = a.x <= b.x ? [a, b] : [b, a];
    const adjacent = Math.abs(r.x - (l.x + l.w) - LAYOUT.coupleGap) < 1;
    const mid = (l.x + l.w / 2 + r.x + r.w / 2) / 2;
    return adjacent ? { x: (l.x + l.w + r.x) / 2, y: l.y + l.h / 2, adjacent, l, r } : { x: mid, y: l.y + l.h + 14, adjacent, l, r };
  }

  function drawLinks(g) {
    const spouseSet = new Set();
    for (const link of lay.links) {
      if (link.type !== 'spouse') continue;
      const a = nodeById(link.a);
      const b = nodeById(link.b);
      if (!a || !b) continue;
      spouseSet.add([link.a, link.b].sort().join('|'));
      const j = coupleJoin(a, b);
      const d = j.adjacent
        ? `M${j.l.x + j.l.w} ${j.y} H${j.r.x}`
        : `M${j.l.x + j.l.w / 2} ${j.l.y + j.l.h} V${j.y} H${j.r.x + j.r.w / 2} V${j.r.y + j.r.h}`;
      const path = svgEl('path', { d, class: `ft-link ft-spouse${link.ended ? ' ft-dashed' : ''}` });
      if (link.ended) path.appendChild(svgEl('title', {}, 'Đã ly hôn'));
      g.appendChild(path);
    }
    for (const link of lay.links) {
      if (link.type !== 'family' && link.type !== 'siblings') continue;
      const kids = link.children.map(nodeById).filter(Boolean);
      if (!kids.length) continue;
      const barY = kids[0].y - 22;
      const xs = kids.map((n) => n.x + n.w / 2);
      let start = null;
      if (link.type === 'family') {
        const ps = link.parents.map(nodeById).filter(Boolean);
        if (ps.length === 2) {
          const j = coupleJoin(ps[0], ps[1]);
          // Two parents with no marriage edge: still joined below their boxes.
          if (!spouseSet.has([ps[0].id, ps[1].id].sort().join('|')) && !j.adjacent) {
            g.appendChild(svgEl('path', {
              d: `M${j.l.x + j.l.w / 2} ${j.l.y + j.l.h} V${j.y} H${j.r.x + j.r.w / 2} V${j.r.y + j.r.h}`,
              class: 'ft-link'
            }));
          }
          start = { x: j.x, y: j.y };
        } else if (ps.length === 1) start = { x: ps[0].x + ps[0].w / 2, y: ps[0].y + ps[0].h };
      }
      const lo = Math.min(...xs, start ? start.x : Infinity);
      const hi = Math.max(...xs, start ? start.x : -Infinity);
      let d = `M${lo} ${barY} H${hi}`;
      if (start) d += ` M${start.x} ${start.y} V${barY}`;
      for (const x of xs) d += ` M${x} ${barY} V${kids[0].y}`;
      g.appendChild(svgEl('path', { d, class: `ft-link${link.dashed ? ' ft-dashed' : ''}` }));
    }
    for (const link of lay.links) {
      if (link.type !== 'tentative') continue;
      const a = nodeById(link.a);
      const b = nodeById(link.b);
      if (!a || !b) continue;
      const ax = a.x + a.w / 2;
      const ay = a.y + a.h / 2;
      const bx = b.x + b.w / 2;
      const by = b.y + b.h / 2;
      g.appendChild(svgEl('line', { x1: ax, y1: ay, x2: bx, y2: by, class: 'ft-link ft-tentative' }));
      g.appendChild(svgEl('text', { x: (ax + bx) / 2, y: (ay + by) / 2 - 4, class: 'ft-tentative-label', 'text-anchor': 'middle' }, 'chờ duyệt'));
    }
  }

  function drawNode(g, n) {
    const p = n.id === 'owner' ? 'owner' : (doc.people || []).find((x) => x.id === n.id);
    const lines = nodeLines(doc, p);
    const box = svgEl('g', { class: `ft-node${lines.owner ? ' ft-owner' : ''}${lines.deceased ? ' ft-deceased' : ''}${selected === n.id ? ' ft-selected' : ''}`, transform: `translate(${n.x} ${n.y})`, tabindex: 0, 'data-id': n.id });
    const stroke = lines.owner ? '#a855f7' : STROKE[genderOf(doc, n.id)];
    const rect = svgEl('rect', { width: n.w, height: n.h, rx: 10, stroke, class: 'ft-box' });
    if (lines.unnamed) rect.setAttribute('stroke-dasharray', '5 4');
    box.appendChild(rect);
    box.appendChild(svgEl('text', { x: 10, y: 21, class: `ft-title${lines.unnamed ? ' ft-unnamed' : ''}` }, clip(lines.title, 19)));
    box.appendChild(svgEl('text', { x: 10, y: 38, class: 'ft-role' }, clip(lines.deceased ? `${lines.role} · đã mất` : lines.role, 24)));
    if (lines.call) box.appendChild(svgEl('text', { x: 10, y: 54, class: 'ft-call' }, clip(lines.call, 24)));
    box.appendChild(svgEl('title', {}, [lines.title, lines.role, lines.call].filter(Boolean).join(' · ')));
    box.addEventListener('click', (e) => {
      e.stopPropagation();
      selected = selected === n.id ? null : n.id;
      draw();
    });
    box.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      // The two clicks before it toggled the box on and off: keep it selected.
      selected = n.id;
      draw();
      editNode(n.id);
    });
    box.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') editNode(n.id);
    });
    g.appendChild(box);
  }

  function pill(g, x, y, text, onClick, cls = '') {
    const el = svgEl('g', { class: `ft-pill ${cls}`, transform: `translate(${x} ${y})` });
    el.appendChild(svgEl('rect', { width: PILL_W, height: PILL_H, rx: 11 }));
    el.appendChild(svgEl('text', { x: PILL_W / 2, y: 15, 'text-anchor': 'middle' }, text));
    el.addEventListener('pointerdown', (e) => e.stopPropagation());
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      onClick();
    });
    g.appendChild(el);
  }

  function drawMenu(g) {
    const n = selected && nodeById(selected);
    if (!n) return;
    const menu = new Set(relativeMenu(doc, n.id));
    const cx = n.x + n.w / 2;
    const top = n.y - PILL_H - 8;
    const bottom = n.y + n.h + 8;
    const midY = n.y + n.h / 2 - PILL_H / 2;
    const at = {
      father: [cx - PILL_W - 4, top],
      mother: [cx + 4, top],
      older: [n.x - PILL_W - 8, midY],
      younger: [n.x + n.w + 8, midY],
      spouse: [cx - PILL_W - 4, bottom],
      child: [cx + 4, bottom]
    };
    for (const kind of Object.keys(at)) {
      if (!menu.has(kind)) continue;
      pill(g, at[kind][0], at[kind][1], `+ ${KIND_LABELS[kind]}`, () => openAdd(n.id, kind));
    }
    pill(g, cx - PILL_W / 2, bottom + PILL_H + 6, '✎ Sửa', () => editNode(n.id), 'ft-pill-edit');
  }

  function draw() {
    // Redrawing replaces the boxes: give keyboard focus back to the same person.
    const focusId = document.activeElement?.closest?.('.ft-node')?.getAttribute('data-id') || null;
    stage.textContent = '';
    if (!lay) return;
    const labels = svgEl('g', { class: 'ft-gens' });
    for (const row of lay.gens) labels.appendChild(svgEl('text', { x: 12, y: row.y + LAYOUT.boxH / 2 + 4 }, row.label));
    stage.appendChild(labels);
    const links = svgEl('g');
    drawLinks(links);
    stage.appendChild(links);
    const nodes = svgEl('g');
    for (const n of lay.nodes) drawNode(nodes, n);
    stage.appendChild(nodes);
    const menu = svgEl('g');
    drawMenu(menu);
    stage.appendChild(menu);
    if (focusId) [...nodes.children].find((el) => el.getAttribute('data-id') === focusId)?.focus();
  }

  function drawStrips() {
    for (const [box, list, empty] of [[outside, lay.outside, 'Chưa có ai.'], [unlinked, lay.unlinked, 'Ai cũng đã ở trong cây.']]) {
      box.textContent = '';
      if (!list.length) {
        box.appendChild(htmlEl('span', 'ft-chip-empty', empty));
        continue;
      }
      for (const id of list) {
        const p = (doc.people || []).find((x) => x.id === id);
        const lines = nodeLines(doc, p);
        const chip = htmlEl('button', 'ft-chip', `${lines.title} · ${lines.role}`);
        chip.type = 'button';
        chip.addEventListener('click', () => openPerson(id));
        box.appendChild(chip);
      }
    }
    warn.textContent = lay.warnings.length ? `Lưu ý: ${lay.warnings.join(' ')}` : '';
    warn.hidden = !lay.warnings.length;
  }

  // ---- drawer: person card or the short "add" form ----
  function closeDrawer() {
    drawerState = null;
    drawer.hidden = true;
    drawer.textContent = '';
  }

  function drawerFrame(title) {
    drawer.textContent = '';
    drawer.hidden = false;
    const head = htmlEl('div', 'ft-drawer-head');
    head.appendChild(htmlEl('strong', '', title));
    const close = htmlEl('button', 'memory-btn', '×');
    close.type = 'button';
    close.title = 'Đóng';
    close.addEventListener('click', closeDrawer);
    head.appendChild(close);
    drawer.appendChild(head);
    const body = htmlEl('div', 'ft-drawer-body');
    drawer.appendChild(body);
    return body;
  }

  function editNode(id) {
    if (id === 'owner') {
      closeDrawer();
      setFull(false);
      onOwnerEdit?.();
      return;
    }
    openPerson(id);
  }

  function openPerson(id) {
    const p = (doc.people || []).find((x) => x.id === id);
    if (!p) {
      closeDrawer();
      return;
    }
    drawerState = { mode: 'person', id };
    const body = drawerFrame('Thông tin người thân');
    body.appendChild(buildCard(p, { compact: true, inTree: lay.nodes.some((n) => n.id === id) }));
  }

  function openAdd(anchor, kind) {
    drawerState = { mode: 'add', anchor, kind };
    const who = personName(doc, anchor);
    const body = drawerFrame(`Thêm ${KIND_LABELS[kind].toLowerCase()} cho ${who}`);

    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.maxLength = 40;
    nameInput.placeholder = 'VD: dì Hoa, Lan. Để trống nếu chưa muốn đặt tên';
    const nameField = htmlEl('label', 'field');
    nameField.append(htmlEl('span', '', 'Tên gọi'), nameInput);
    body.appendChild(nameField);

    const genderSel = document.createElement('select');
    for (const [v, t] of [['', 'Chưa rõ'], ['f', 'Nữ'], ['m', 'Nam']]) {
      const o = document.createElement('option');
      o.value = v;
      o.textContent = t;
      genderSel.appendChild(o);
    }
    const preset = genderForKind(kind) || (kind === 'spouse' ? ({ m: 'f', f: 'm' }[genderOf(doc, anchor)] || '') : '');
    genderSel.value = preset;
    genderSel.disabled = Boolean(genderForKind(kind));
    const genderField = htmlEl('label', 'field');
    genderField.append(htmlEl('span', '', 'Giới tính'), genderSel);
    body.appendChild(genderField);

    let coParent = null;
    const sp = kind === 'child' ? spouseOf(doc, anchor) : null;
    if (sp) {
      const wrapCo = htmlEl('label', 'checkbox-field');
      coParent = document.createElement('input');
      coParent.type = 'checkbox';
      coParent.checked = true;
      wrapCo.append(coParent, htmlEl('span', '', `Con chung với ${personName(doc, sp)}`));
      body.appendChild(wrapCo);
    }

    // "+ Chồng" of mẹ: usually also bố of her children who have no father
    // listed. Ticked by default; untick for a bố dượng.
    let adopt = null;
    let adoptText = null;
    const kids = kind === 'spouse' ? soleParentChildren(doc, anchor) : [];
    if (kids.length) {
      const wrapAd = htmlEl('label', 'checkbox-field');
      adopt = document.createElement('input');
      adopt.type = 'checkbox';
      adopt.checked = true;
      adoptText = htmlEl('span');
      wrapAd.append(adopt, adoptText);
      body.appendChild(wrapAd);
    }
    const kidsText = kids.map((c) => personName(doc, c)).join(', ');

    // Someone already listed: link instead of a duplicate. People not in the
    // tree first, then those already in it (e.g. mẹ's husband as bố).
    const loose = linkCandidates(doc, anchor, kind, { firstIds: [...(lay?.unlinked || []), ...(lay?.outside || [])] });
    const inTree = new Set((lay?.nodes || []).map((n) => n.id));
    let existingSel = null;
    if (loose.length) {
      existingSel = document.createElement('select');
      const none = document.createElement('option');
      none.value = '';
      none.textContent = '— Tạo người mới —';
      existingSel.appendChild(none);
      for (const id of loose) {
        const o = document.createElement('option');
        o.value = id;
        const p = (doc.people || []).find((x) => x.id === id);
        const role = p?.relationToOwner && p.relationToOwner.key !== 'acquaintance' ? p.relationToOwner.vi : '';
        o.textContent = inTree.has(id) && role ? `${personName(doc, id)} · đang là ${role} của anh` : personName(doc, id);
        existingSel.appendChild(o);
      }
      const exField = htmlEl('label', 'field');
      exField.append(htmlEl('span', '', 'Hoặc chọn người đã có trong danh sách'), existingSel);
      body.appendChild(exField);
    }

    const preview = htmlEl('div', 'ft-preview', 'Lym sẽ hiểu là: …');
    body.appendChild(preview);
    const status = htmlEl('span', 'status-text');

    const input = () => {
      const edges = relativeEdges(doc, anchor, kind, {
        coParent: coParent ? coParent.checked : true,
        adoptChildren: adopt ? adopt.checked : false
      });
      if (existingSel && existingSel.value) return { personId: existingSel.value, edges };
      return { person: { displayName: nameInput.value.trim(), gender: genderSel.value }, edges };
    };

    let seq = 0;
    const updatePreview = async () => {
      const my = (seq += 1);
      const linking = Boolean(existingSel && existingSel.value);
      nameInput.disabled = linking;
      genderSel.disabled = linking || Boolean(genderForKind(kind));
      if (adoptText) {
        const g = linking ? genderOf(doc, existingSel.value) : genderSel.value;
        const word = g === 'm' ? 'bố' : g === 'f' ? 'mẹ' : 'bố/mẹ';
        adoptText.textContent = `Cũng là ${word} của ${kidsText} (bỏ dấu nếu là ${g === 'f' ? 'mẹ kế' : g === 'm' ? 'bố dượng' : 'bố dượng, mẹ kế'})`;
      }
      if (!api.previewPeopleRelative) return;
      let res = null;
      try {
        res = await api.previewPeopleRelative(input());
      } catch {
        res = null;
      }
      if (my !== seq) return;
      if (!res?.ok) {
        preview.textContent = errors[res?.reason] || 'Chưa xem trước được.';
        preview.classList.add('ft-preview-bad');
        return;
      }
      preview.classList.remove('ft-preview-bad');
      const rel = res.relationToOwner && res.relationToOwner.key !== 'acquaintance' ? `${res.relationToOwner.vi} của anh` : 'Lym chưa suy ra được quan hệ với anh';
      preview.textContent = `Lym sẽ hiểu là: ${rel} · Lym gọi: ${res.address?.other || '?'}`;
    };
    for (const el of [nameInput, genderSel, coParent, adopt, existingSel]) {
      el?.addEventListener('input', updatePreview);
      el?.addEventListener('change', updatePreview);
    }
    updatePreview();

    const actions = htmlEl('div', 'action-row');
    const addBtn = htmlEl('button', 'btn-primary', 'Thêm');
    addBtn.type = 'button';
    const cancel = htmlEl('button', 'btn-secondary', 'Huỷ');
    cancel.type = 'button';
    cancel.addEventListener('click', closeDrawer);
    addBtn.addEventListener('click', async () => {
      addBtn.disabled = true;
      let res = null;
      try {
        res = await api.addPeopleRelative(input());
      } catch {
        res = null;
      }
      addBtn.disabled = false;
      if (!res?.ok) {
        status.textContent = errors[res?.reason] || 'Chưa thêm được.';
        status.className = 'status-text err';
        return;
      }
      selected = res.person.id;
      closeDrawer();
      await refresh();
      openPerson(res.person.id);
    });
    actions.append(addBtn, cancel, status);
    body.appendChild(actions);
    nameInput.focus();
  }

  // ---- full window ----
  function setFull(on) {
    wrap.classList.toggle('ft-full', on);
    requestAnimationFrame(fit);
  }
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    // Only for keys pressed in the tree (or with nothing focused) or while it fills the window.
    if (!wrap.contains(e.target) && e.target !== document.body && !wrap.classList.contains('ft-full')) return;
    if (!drawer.hidden) closeDrawer();
    else if (wrap.classList.contains('ft-full')) setFull(false);
  });

  function render(next) {
    doc = next && typeof next === 'object' ? next : { owner: {}, people: [], relations: [] };
    lay = layoutTree(doc);
    if (selected && !lay.nodes.some((n) => n.id === selected)) selected = null;
    draw();
    drawStrips();
    // Fit on first show and whenever someone is added or removed.
    if (!fitted || lay.nodes.length !== lastCount) requestAnimationFrame(fit);
    lastCount = lay.nodes.length;
    // Keep the drawer in step with the saved data.
    if (drawerState?.mode === 'person') {
      if ((doc.people || []).some((p) => p.id === drawerState.id)) openPerson(drawerState.id);
      else closeDrawer();
    }
  }

  return {
    render,
    openPerson,
    fit,
    toggleFull: () => setFull(!wrap.classList.contains('ft-full'))
  };
}
