// Stage 2.3l: the family tree in Settings > "Người thân". Pure helpers, no DOM
// and no IPC: which "+" buttons a box shows, the edges each button makes, where
// every box goes, and the words inside a box. familyTreeView.js draws them.
//
// The edges use the same shapes as peopleView.relationEdgeFor and kinGraph:
// parent_of (from parent to child, kind 'bio'), sibling_of with an order
// ('from_older' = `from` is the older one), spouse_of (no `until` = still
// married). "NEW" stands for the person being added; main swaps in the id.

export const RELATIVE_KINDS = ['father', 'mother', 'older', 'younger', 'spouse', 'child'];

export const KIND_LABELS = {
  father: 'Bố',
  mother: 'Mẹ',
  older: 'Anh/Chị',
  younger: 'Em',
  spouse: 'Vợ/Chồng',
  child: 'Con'
};

function confirmed(doc) {
  return (Array.isArray(doc?.relations) ? doc.relations : []).filter((e) => e && e.confidence === 'confirmed');
}

function hasNode(doc, id) {
  if (id === 'owner') return true;
  return (Array.isArray(doc?.people) ? doc.people : []).some((p) => p && p.id === id);
}

export function genderOf(doc, id) {
  const g = id === 'owner' ? (doc?.owner?.gender || 'm') : (doc?.people || []).find((p) => p && p.id === id)?.gender;
  return g === 'm' || g === 'f' ? g : '';
}

const isBio = (e) => (e.kind || 'bio') === 'bio';

export function bioParentsOf(doc, id) {
  return confirmed(doc).filter((e) => e.type === 'parent_of' && e.to === id && isBio(e)).map((e) => e.from);
}

// Current spouses (an edge with `until` is a past marriage).
export function spousesOf(doc, id) {
  return confirmed(doc)
    .filter((e) => e.type === 'spouse_of' && !e.until && (e.from === id || e.to === id))
    .map((e) => (e.from === id ? e.to : e.from));
}

export function spouseOf(doc, id) {
  const s = spousesOf(doc, id);
  return s.length === 1 ? s[0] : null;
}

export function genderForKind(kind) {
  if (kind === 'father') return 'm';
  if (kind === 'mother') return 'f';
  return '';
}

// The "+" buttons a box shows: no third parent, no second father or mother,
// no second spouse while married.
export function relativeMenu(doc, id) {
  if (!hasNode(doc, id)) return [];
  const parents = bioParentsOf(doc, id);
  const parentGenders = parents.map((p) => genderOf(doc, p));
  const out = [];
  if (parents.length < 2 && !parentGenders.includes('m')) out.push('father');
  if (parents.length < 2 && !parentGenders.includes('f')) out.push('mother');
  out.push('older', 'younger');
  if (spousesOf(doc, id).length === 0) out.push('spouse');
  out.push('child');
  return out;
}

// The edges for "+ <kind>" on box `id`. opts.coParent: a child of `id` and
// their spouse (default true when there is exactly one spouse).
export function relativeEdges(doc, id, kind, opts = {}) {
  if (!doc || !hasNode(doc, id) || !RELATIVE_KINDS.includes(kind)) return [];
  const parents = bioParentsOf(doc, id);
  switch (kind) {
    case 'father':
    case 'mother': {
      const edges = [{ from: 'NEW', to: id, type: 'parent_of', kind: 'bio' }];
      // The other parent, if alone and not married to someone else, marries the new one.
      if (parents.length === 1 && spousesOf(doc, parents[0]).length === 0) {
        edges.push({ from: 'NEW', to: parents[0], type: 'spouse_of' });
      }
      return edges;
    }
    case 'older':
    case 'younger': {
      // Ordered sibling edge (order is meaning: bác or chú, anh họ or em họ),
      // plus the same parents, so the tree knows where to draw them.
      const edges = [{ from: 'NEW', to: id, type: 'sibling_of', order: kind === 'older' ? 'from_older' : 'from_younger' }];
      for (const p of parents) edges.push({ from: p, to: 'NEW', type: 'parent_of', kind: 'bio' });
      return edges;
    }
    case 'spouse':
      return [{ from: 'NEW', to: id, type: 'spouse_of' }];
    case 'child': {
      const edges = [{ from: id, to: 'NEW', type: 'parent_of', kind: 'bio' }];
      const sp = spouseOf(doc, id);
      if (sp && opts.coParent !== false) edges.push({ from: sp, to: 'NEW', type: 'parent_of', kind: 'bio' });
      return edges;
    }
    default:
      return [];
  }
}
