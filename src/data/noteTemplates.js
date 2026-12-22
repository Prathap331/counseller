export const TEMPLATES = {
  soap: {
    name: 'SOAP', sub: 'Subjective · Objective · Assessment · Plan',
    when: 'Widely used in medical, shared or insurance-driven settings. Tracks what the client reports, what you observe, your formulation and next steps.',
    sections: [['S', 'Subjective', 'What the client and parents reported'], ['O', 'Objective', 'What you observed and measured'], ['A', 'Assessment', 'Clinical formulation and progress'], ['P', 'Plan', 'Homework and next steps']]
  },
  dap: {
    name: 'DAP', sub: 'Data · Assessment · Plan',
    when: 'A leaner option for psychotherapy and busy days. Reports and observations are merged into one Data section.',
    sections: [['D', 'Data', 'What was reported and what you observed, together'], ['A', 'Assessment', 'Your interpretation and progress'], ['P', 'Plan', 'Homework and next steps']]
  },
  birp: {
    name: 'BIRP', sub: 'Behavior · Intervention · Response · Plan',
    when: 'For behavioral and skills-based work, where progress is tied to observable actions and reactions.',
    sections: [['B', 'Behavior', 'Observable actions, mood and presentation'], ['I', 'Intervention', 'What you did in the session'], ['R', 'Response', 'How the client reacted'], ['P', 'Plan', 'Homework and next steps']]
  },
  girp: {
    name: 'GIRP', sub: 'Goal · Intervention · Response · Plan',
    when: "Built around the treatment plan's goals. Pick the goals this session worked on.",
    sections: [['I', 'Intervention', 'What you did in the session'], ['R', 'Response', 'Progress towards the goals'], ['P', 'Plan', 'Homework and next steps']]
  },
  narr: {
    name: 'Narrative / Custom', sub: 'Free text, intake & evaluation forms',
    when: 'For intakes, psychological evaluations, or sessions where fixed sections feel forced.',
    sections: []
  }
};
export const NARRATIVE_FORMS = ['Free-text narrative', 'Initial intake', 'Psychological evaluation', 'Progress review', 'Discharge summary'];

// Where each section's text goes when the note moves to another template.
const MAP = {
  soap: { dap: { S: 'D', O: 'D' }, birp: { S: 'B', O: 'B', A: 'R' }, girp: { S: 'R', O: 'R', A: 'R' } },
  dap: { soap: { D: 'S' }, birp: { D: 'B', A: 'R' }, girp: { D: 'R', A: 'R' } },
  birp: { soap: { B: 'O', I: 'O', R: 'A' }, dap: { B: 'D', I: 'D', R: 'A' }, girp: { B: 'R' } },
  girp: { soap: { I: 'O', R: 'A' }, dap: { I: 'D', R: 'A' }, birp: {} }
};

export function convertFields(fields, from, to) {
  const out = {};
  const add = (key, text) => { if (text?.trim()) out[key] = out[key] ? `${out[key]}\n\n${text}` : text; };
  if (to === 'narr') {
    out.form = NARRATIVE_FORMS[0];
    TEMPLATES[from].sections.forEach(([k, label]) => { if (fields[k]?.trim()) add('text', `${label}\n${fields[k]}`); });
  } else if (from === 'narr') {
    add(TEMPLATES[to].sections[0][0], fields.text);
  } else {
    TEMPLATES[from].sections.forEach(([k]) => add(MAP[from][to][k] || k, fields[k]));
  }
  return out;
}

// Changes a draft's template in place. Switching straight back restores the original split.
export function switchTemplate(note, to) {
  if (note.tpl === to) return;
  const { tpl: from, fields, prev } = note;
  const untouched = prev?.tpl === to && prev.converted === JSON.stringify(fields);
  const next = untouched ? prev.fields : convertFields(fields, from, to);
  note.prev = { tpl: from, fields, converted: JSON.stringify(next) };
  note.fields = next;
  note.tpl = to;
}

export const noteIsEmpty = (n) => !Object.entries(n.fields).some(([k, v]) => k !== 'form' && v?.trim());
