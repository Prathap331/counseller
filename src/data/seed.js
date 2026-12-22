import { TODAY } from '../lib/dates';

// Sample data from the design. Every person here is fictional.

export const SUPERVISOR = 'Dr. K. Menon';

export const shortName = (name) => {
  const parts = name.trim().split(/\s+/);
  return /^dr\.?$/i.test(parts[0]) && parts.length > 1 ? `Dr. ${parts[parts.length - 1]}` : parts[0];
};
export const initials = (name) => name.replace(/^dr\.?\s+/i, '').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();

export const BACKGROUND_SECTIONS = [
  ['personal', 'Personal information', ['Full name', 'Date of birth · age', 'Gender', 'Languages', 'City', 'Contact', 'Registered']],
  ['concerns', 'Presenting concerns', ['Primary', 'Secondary', 'Onset', 'Referred by', "Parent's complaint", "Parent's expectations", "Client's own words"]],
  ['clinical', 'Clinical history', ['Previous therapy', 'External reports', 'Psychiatric care', 'Previous risk history']],
  ['medical', 'Medical history', ['Conditions', 'Medications', 'Allergies', 'Sleep', 'Paediatrician'], true],
  ['dev', 'Developmental history', ['Pregnancy & birth', 'Milestones', 'Temperament', 'Early separation']],
  ['edu', 'Educational history', ['School · class', 'Performance', 'Attendance', 'Teacher concerns', 'Support at school']],
  ['family', 'Family history', ['Household', "Parents' work", 'Family dynamics', 'Recent changes', 'Mental health in family', 'Cultural context'], true]
];

function client(id, name, age, concern, service, pkg, extra = {}) {
  return {
    id, name, age, concern, service, pkg,
    status: 'active', state: 'Active', languages: '', safety: false, isNew: false,
    prep: { last: '', aim: '', chips: [] },
    guardians: [], background: { personal: { 'Full name': name }, concerns: concern ? { Primary: concern } : {} },
    goals: [], activities: [],
    plan: { version: 1, approved: '', review: '', formulation: '', approach: [], estimated: '', frequency: '', mix: '', milestones: [], discharge: [], referral: '', history: [] },
    pending: [], completed: [], scores: [],
    consents: [], observations: [], documents: [],
    risk: { level: 'Not assessed', reviewed: '', by: '', history: [], factors: [], protective: [], safetyPlan: null, escalations: [], incidents: [] },
    changes: [], invites: '',
    ...extra
  };
}

const pkg = (total, base, name = 'Counselling package') => ({ name, total, base, paid: true, validUntil: '' });

export function makeSeed(user) {
  const name = user.user_metadata?.full_name || user.user_metadata?.name || user.email.split('@')[0];
  const me = shortName(name);

  const riya = client('CL-1095', 'Riya S.', 11, 'School refusal, anxiety', 'Child counselling', {
    name: 'Child anxiety programme', total: 14, base: 0, paid: true, validUntil: '31 Mar',
    summary: '9 child · 4 parent · 1 joint · 50 min · Mondays 14:00 · bought 12 Sep 2026'
  }, {
    state: 'Active · improving',
    languages: 'Hindi, English',
    prep: {
      last: 'Fewer morning stomach aches; still avoids Monday assembly.',
      aim: 'Agree a shared morning plan; rehearse coping steps with mother.',
      chips: [['good', 'Feelings diary 5/7'], ['warn', 'Parent praise log 2/7'], ['mute', 'No safety concerns']],
      agenda: ['Check-in: how was this morning?', 'Build the shared morning plan together', 'Rehearse coping steps with mother', "Agree this week's brave step"]
    },
    guardians: [
      { id: 'g1', name: 'Pooja S.', relation: 'Mother', role: 'primary guardian', phone: '+91 98••• ••210', verified: true, access: { schedule: true, messages: true, summaries: true, assessments: false } },
      { id: 'g2', name: 'Rahul S.', relation: 'Father', role: 'guardian', phone: '+91 99••• ••482', verified: true, access: { schedule: true, messages: false, summaries: false, assessments: false } }
    ],
    background: {
      personal: { 'Full name': 'Riya S.', 'Date of birth · age': '14 Mar 2015 · 11 yrs', Gender: 'Female', Languages: 'Hindi (home), English (school)', City: 'Pune', Contact: 'Through guardian (minor)', Registered: '12 Sep 2026' },
      concerns: { Primary: 'School refusal; morning stomach aches on school days', Secondary: 'Anticipatory anxiety in performance situations; difficulty focusing on homework', Onset: 'About 6 months, after change of school', 'Referred by': 'Self-referred by mother', "Parent's complaint": '"She cries every Sunday night and refuses to get ready on Monday."', "Parent's expectations": 'Regular attendance; calmer mornings', "Client's own words": '"I feel sick when I think about assembly."' },
      clinical: { 'Previous therapy': 'None', 'External reports': 'School counsellor note, Aug 2026 (in Documents)', 'Psychiatric care': 'None reported', 'Previous risk history': 'None reported' },
      medical: { Conditions: 'Recurrent abdominal pain — paediatrician found no physical cause (Jul 2026)', Medications: 'None', Allergies: 'None known', Sleep: 'Bedtime after 22:30; difficulty falling asleep on Sundays', Paediatrician: 'Dr. M. Kulkarni · contact on file' },
      dev: { 'Pregnancy & birth': 'Full term, no complications reported', Milestones: 'Motor and speech on time', Temperament: 'Described as shy and cautious with new people', 'Early separation': 'Cried at preschool drop-off for first 3 months' },
      edu: { 'School · class': 'CBSE school, Class 6 (new school since Apr 2026)', Performance: 'Above average; recent drop in Maths', Attendance: 'Sep: 55% → Dec: 80%', 'Teacher concerns': 'Avoids reading aloud; quiet in group work', 'Support at school': 'Class teacher aware; seat near door' },
      family: { Household: 'Mother, father, younger brother (6)', "Parents' work": 'Mother: teacher · Father: IT, travels often', 'Family dynamics': 'Warm relationship with mother; father less available on weekdays', 'Recent changes': 'House move and school change, Apr 2026', 'Mental health in family': 'Recorded · visible to treating clinician only', 'Cultural context': 'Joint family visits on weekends' }
    },
    goals: [
      { id: 'go1', title: 'Attend school at least 4 days a week', term: 'Short-term', who: 'child', state: 'On track', baseline: '2.5 days', now: '4 days', target: '4–5 days', by: 'Jan', pct: 80, measure: 'school attendance record · linked activity: brave steps' },
      { id: 'go2', title: 'Use 2 coping strategies when anxious', term: 'Long-term', who: 'child', state: 'On track', baseline: '0 of 7 days', now: '4 of 7 days', target: '6 of 7 days', by: 'Mar', pct: 60, measure: 'feelings diary, self-report · linked activity: feelings diary' },
      { id: 'go3', title: 'Consistent bedtime routine before 21:30', term: 'Short-term', who: 'parent', state: 'Needs attention', baseline: '1 of 7 nights', now: '2 of 7 nights', target: '5 of 7 nights', by: 'Jan', pct: 35, measure: 'parent log · linked activity: praise log' }
    ],
    activities: [
      { id: 'a1', title: 'Feelings diary', sub: 'Worksheet attached', who: 'Riya', often: 'Daily', due: '27 Dec', done: '5 of 7', tone: 'good', feedback: '' },
      { id: 'a2', title: 'Brave step ladder', who: 'Riya', often: 'Weekly', due: '28 Dec', done: 'Step 2 of 5', tone: 'good', feedback: '' },
      { id: 'a3', title: 'Praise log', who: 'Parents', often: 'Daily', due: '27 Dec', done: '2 of 7', tone: 'warn', feedback: '' },
      { id: 'a4', title: 'Shared morning plan', who: 'Riya + mother', often: 'School days', due: 'From 22 Dec', done: 'Starts today', tone: 'mute', feedback: '' }
    ],
    plan: {
      version: 3, approved: `Approved by ${SUPERVISOR} (supervisor) on 2 Nov`, review: '4 Jan',
      formulation: 'School change in April triggered anticipatory anxiety in performance situations. Staying home brings relief, which keeps the avoidance going. Strong bond with mother is a key protective factor.',
      primary: 'School refusal', secondary: 'Anticipatory anxiety; focus on homework',
      approach: ['CBT', 'Graded exposure', 'Parent coaching'],
      estimated: '14 (revised from 12)', frequency: 'Weekly child · parent every 3rd', mix: '9 child · 4 parent · 1 joint',
      milestones: [
        { id: 'm1', title: 'Baseline assessment', when: '21 Sep', done: true },
        { id: 'm2', title: 'Attends 3+ days a week', when: '30 Nov', done: true },
        { id: 'm3', title: 'Joint morning plan agreed', when: 'Today', done: false },
        { id: 'm4', title: 'Plan review', when: '4 Jan', done: false }
      ],
      discharge: ['Full attendance for 4 weeks in a row', 'Uses coping steps without prompting', 'Parents keep routine without weekly support'],
      referral: 'None. Consider learning assessment if Maths drop persists.',
      history: [['2 Nov', 'Version 3 approved; sessions revised from 12 to 14'], ['5 Oct', 'Version 2'], ['21 Sep', 'Version 1 created']]
    },
    pending: [
      { id: 'p1', title: 'Strengths & difficulties (parent)', to: 'Pooja S. · mother', due: '24 Dec', status: 'Not started', reminded: '' },
      { id: 'p2', title: 'Child anxiety self-report · reassessment', to: 'Riya', due: '8 Feb', status: 'Scheduled', reminded: '' }
    ],
    completed: [
      { id: 'c1', title: 'Child anxiety self-report', sub: 'v2 · Riya', date: '14 Dec', score: '31', text: 'Reduced from baseline; still elevated in social items' },
      { id: 'c2', title: 'Strengths & difficulties', sub: 'Parent form · Pooja S.', date: '30 Nov', score: '17', text: 'Emotional subscale improving' },
      { id: 'c3', title: 'Teacher report', sub: 'Uploaded PDF · school', date: '20 Nov', score: '', text: 'Notes avoidance of reading aloud' },
      { id: 'c4', title: 'Initial screening & clinical interview', sub: `Baseline · ${me}`, date: '21 Sep', score: '', text: 'Formulation recorded in plan' }
    ],
    scores: [
      { name: 'Child anxiety self-report', points: [['Sep (baseline)', 42], ['Nov', 37], ['Dec', 31]] },
      { name: 'Strengths & difficulties (parent)', points: [['Sep (baseline)', 21], ['Nov', 18], ['Dec', 17]] }
    ],
    consents: [
      { id: 'k1', title: 'Counselling services (v2)', by: 'Pooja S.', date: '12 Sep', status: 'Active' },
      { id: 'k2', title: 'Child assent', by: 'Riya, explained verbally', date: '21 Sep', status: 'Recorded' },
      { id: 'k3', title: 'Online video sessions', by: 'Pooja S.', date: '12 Sep', status: 'Active' },
      { id: 'k4', title: 'Contact with school', by: 'Pooja S.', date: '20 Nov', status: 'Active' },
      { id: 'k5', title: 'Session recording', by: '—', date: '—', status: 'Not given' }
    ],
    observations: [
      { id: 'o1', meta: '20 Dec · Pooja · pre-session form', text: 'Went to school 4 of 5 days. Still cries on Sunday nights, but shorter.' },
      { id: 'o2', meta: '16 Nov · Pooja · parent session', text: 'Expectation: calm mornings without bargaining.' }
    ],
    documents: [{ id: 'd1', name: 'School counsellor note.pdf', when: 'Aug' }, { id: 'd2', name: 'Teacher report.pdf', when: 'Nov' }],
    risk: {
      level: 'Low', reviewed: '30 Nov', by: me,
      history: [
        { id: 'r1', date: '30 Nov', type: 'Scheduled review', level: 'Low', text: 'No self-harm thoughts; no safeguarding concerns' },
        { id: 'r2', date: '21 Sep', type: 'Intake screening', level: 'Low', text: 'Distress linked to school only; good family support' }
      ],
      factors: ['Recent school change', 'Physical symptoms when anxious'],
      protective: ['Close, supportive relationship with mother', 'Engaged in sessions and homework', 'One close friend at school', 'Class teacher aware and supportive'],
      safetyPlan: null, escalations: [], incidents: []
    },
    changes: [
      { date: '5 Dec', text: `Session 7 moved from 14:00 to 17:00 on 7 Dec at mother's request (school event). Approved by ${me}.` },
      { date: '12 Sep', text: '14-session schedule drafted from package and confirmed. Invites sent.' }
    ],
    invites: 'Sent · 14 accepted'
  });

  const guardian = (gName, relation) => [{ id: 'g1', name: gName, relation, role: 'primary guardian', phone: '', verified: true, access: { schedule: true, messages: true, summaries: false, assessments: false } }];

  const clients = [
    client('CL-1187', 'Ishita K.', 19, 'Low mood, exam stress', 'Young adult counselling', pkg(10, 2), { safety: true }),
    riya,
    client('CL-1210', 'Kabir N.', 22, '', 'Initial consultation', pkg(8, 0), { isNew: true }),
    client('CL-1031', 'Aarav M.', 14, 'Social anxiety', 'Adolescent counselling', pkg(12, 5)),
    client('CL-1042', 'Arnav M.', 13, 'Emotional regulation', 'Adolescent counselling', pkg(12, 8), { safety: true, guardians: guardian('Neha M.', 'Mother') }),
    client('CL-1066', 'Tanvi P.', 16, 'Learning difficulties', 'Psychological assessment', pkg(4, 1)),
    client('CL-1076', 'Naina V.', 10, 'Separation anxiety', 'Child counselling', pkg(10, 4), { guardians: guardian('Sunil V.', 'Father') }),
    client('CL-1201', 'Aditi G.', 10, '', 'Child counselling', pkg(10, 1), { guardians: guardian('Kavita G.', 'Mother') }),
    client('CL-1112', 'Dev R.', null, '', 'Individual counselling', pkg(8, 4)),
    client('CL-1088', 'Meera J.', null, '', 'Follow-up', null),
    client('CL-1129', 'Rohan B.', null, '', 'Individual counselling', pkg(6, 3)),
    client('CL-1139', 'Vihaan D.', 11, '', 'Child counselling', pkg(10, 6)),
    client('CL-1193', 'Sana Q.', null, '', 'Individual counselling', pkg(6, 1)),
    client('CL-1150', 'Iyer family', null, '', 'Family counselling', null),
    client('CL-1163', 'Sharma parents', null, '', 'Parent counselling', null),
    client('CL-1171', 'Kapoor parents', null, '', 'Parent counselling', null)
  ];

  const s = (id, clientId, date, time, kind, n, extra = {}) => ({ id, clientId, date, time, dur: 50, kind, n, status: 'scheduled', ...extra });
  const D = { status: 'done' };
  const R = 'CL-1095';
  const sessions = [
    s('r1', R, '2026-09-21', '14:00', 'child', 1, D), s('r2', R, '2026-10-05', '14:00', 'parent', 2, D),
    s('r3', R, '2026-10-19', '14:00', 'child', 3, D), s('r4', R, '2026-11-02', '14:00', 'child', 4, D),
    s('r5', R, '2026-11-16', '14:00', 'parent', 5, D), s('r6', R, '2026-11-30', '14:00', 'child', 6, D),
    s('r7', R, '2026-12-07', '17:00', 'child', 7, { ...D, movedFrom: '14:00' }), s('r8', R, '2026-12-14', '14:00', 'child', 8, D),
    s('r9', R, TODAY, '14:00', 'joint', 9, { label: 'Riya S. + mother' }), s('r10', R, '2026-12-28', '14:00', 'parent', 10),
    s('r11', R, '2027-01-04', '14:00', 'child', 11), s('r12', R, '2027-01-11', '14:00', 'child', 12),
    s('r13', R, '2027-01-18', '14:00', 'parent', 13), s('r14', R, '2027-01-25', '14:00', 'child', 14),

    s('m1', 'CL-1031', TODAY, '09:00', 'individual', 6, D),
    s('m2', 'CL-1042', TODAY, '10:00', 'parent', 9, { ...D, label: 'Mehta parents' }),
    s('m3', 'CL-1187', TODAY, '11:30', 'individual', 3, { waiting: true }),
    s('m4', 'CL-1210', TODAY, '16:00', 'individual', 1),
    s('m5', 'CL-1066', TODAY, '17:30', 'assessment', 2),
    s('t1', 'CL-1112', '2026-12-22', '10:00', 'individual', 5),
    s('t2', 'CL-1163', '2026-12-22', '15:00', 'parent', 3),
    s('t3', 'CL-1201', '2026-12-22', '17:00', 'child', 2),
    s('w1', 'CL-1076', '2026-12-23', '11:00', 'child', 5),
    s('w2', 'CL-1088', '2026-12-23', '14:00', 'individual', null),
    s('w3', 'CL-1150', '2026-12-23', '17:00', 'joint', null, { dur: 90 }),
    s('h1', 'CL-1129', '2026-12-24', '10:00', 'individual', 4),
    s('h2', 'CL-1042', '2026-12-24', '14:00', 'individual', 10, { urgent: true }),
    s('h3', 'CL-1171', '2026-12-24', '16:00', 'parent', 2),
    s('s1', 'CL-1139', '2026-12-26', '10:00', 'child', 7),
    s('s2', 'CL-1193', '2026-12-26', '11:00', 'individual', 2),
    s('n1', 'CL-1031', '2026-12-28', '09:00', 'individual', 7)
  ];

  const note = (id, sessionId, tpl, status, fields, extra = {}) => {
    const ses = sessions.find((x) => x.id === sessionId);
    return {
      id, clientId: ses?.clientId, sessionId, kind: ses?.kind, date: ses?.date, tpl, status, fields,
      goals: [], interventions: [], clinical: 'Not assessed', safety: 'none', privateText: '', share: false,
      savedAt: '', signedAt: '', cosignedAt: '', comment: '', addenda: [], versions: [], ...extra
    };
  };
  const signed = (d, cd) => ({ signedAt: d, cosignedAt: cd || '', signedBy: me, versions: [{ at: d, by: me, text: 'Signed and finalized' }, ...(cd ? [{ at: cd, by: SUPERVISOR, text: 'Co-signed' }] : [])] });
  const notes = [
    note('n8', 'r8', 'soap', 'draft', {
      S: 'Says mornings are "less scary" this week; still worried about Monday assembly. Mother: attended 4 of 5 days; bedtime after 22:30.',
      O: 'Brighter affect; brief tearfulness about assembly. Engaged throughout; named 2 worry thoughts and one alternative.',
      A: 'Anticipatory anxiety around performance situations drives avoidance; attendance gains suggest exposure steps are working.',
      P: 'Riya: feelings diary daily, one "brave step" before Monday. Parents: praise log, screens off by 21:30. Next: joint session to build a shared morning plan.'
    }, { interventions: ['Psychoeducation', 'Cognitive restructuring', 'Breathing'], clinical: 'Improving', goals: ['go1', 'go2'], share: true, savedAt: '14:52', versions: [{ at: '14 Dec 14:52', by: me, text: 'Draft saved' }] }),
    note('n7', 'r7', 'soap', 'cosigned', {
      S: 'Two school days missed this week. Says Monday assembly feels "like everyone is staring". Mother reports Sunday-night crying has reduced.',
      O: 'Anxious at start, settled after breathing practice. Completed worry ladder with 5 steps.',
      A: 'Avoidance maintained by relief on staying home. Ready to start graded exposure from the lowest step.',
      P: 'Brave step: enter school by the side gate on Monday. Feelings diary daily. Next: introduce joint planning with mother.'
    }, { interventions: ['Graded exposure', 'Breathing'], addenda: [{ id: 'ad1', date: '10 Dec', by: me, reason: 'New information', text: 'School confirmed Riya entered through the side gate on Monday and attended all classes.' }], ...signed('7 Dec 18:10', '9 Dec') }),
    note('n6', 'r6', 'soap', 'finalized', { S: 'Attended 3 days this week.', O: 'Calmer at arrival; joined in planning.', A: 'Low risk at scheduled review.', P: 'Start the worry ladder next session.' }, signed('30 Nov 15:20')),
    note('n5', 'r5', 'narr', 'cosigned', { form: 'Free-text narrative', text: 'Parent session. Expectation: calm mornings without bargaining. Introduced the praise log.' }, signed('16 Nov 15:10', '18 Nov')),
    note('n4', 'r4', 'soap', 'cosigned', { S: 'Stomach aches on school mornings.', O: 'Practised breathing.', A: 'Treatment plan version 3 agreed.', P: 'Feelings diary daily.' }, signed('2 Nov 15:05', '4 Nov')),
    note('n3', 'r3', 'soap', 'cosigned', { S: 'Worried about being late.', O: 'Quiet, warmed up with drawing.', A: 'Anticipatory anxiety.', P: 'Name one worry each day.' }, signed('19 Oct 15:00', '21 Oct')),
    note('n2', 'r2', 'narr', 'cosigned', { form: 'Free-text narrative', text: 'Parent session covering morning routine and school contact.' }, signed('5 Oct 15:00', '7 Oct')),
    note('n1', 'r1', 'narr', 'cosigned', { form: 'Initial intake', text: 'Initial assessment. Distress linked to school only; good family support.' }, signed('21 Sep 15:15', '23 Sep')),
    note('nv4', null, 'soap', 'returned', { S: 'Settled more quickly at drop-off this week.', O: 'Played independently for part of the session.', A: 'Separation anxiety easing.', P: 'Continue the goodbye routine.' }, { clientId: 'CL-1076', kind: 'child', date: '2026-12-16', title: 'Session 4', comment: 'Please record the safety check outcome for this session.' })
  ];

  const conversations = [
    { id: 'v1', clientId: R, who: 'Pooja S.', role: 'Mother of Riya S.', type: 'parent', unread: 2, time: '10:42', waiting: 'Parent questionnaire · due 24 Dec', files: ['Calm-evening routine.pdf', 'Praise log template.pdf'], messages: [
      { day: 'Yesterday' },
      { from: 'them', text: "Riya was very nervous about Monday again tonight. Is there anything we should do before tomorrow's session?", at: '19:02' },
      { from: 'me', text: "Thank you for letting me know. Keep tonight calm and try the 5-minute breathing practice together. We'll plan mornings together in tomorrow's joint session.", at: '19:20 · read' },
      { from: 'me', file: 'Calm-evening routine.pdf', text: 'Approved worksheet', at: '19:21' },
      { day: 'Today' },
      { from: 'them', text: 'She used the side gate again this morning and went in on her own!', at: '10:40' },
      { from: 'them', text: 'Should I fill in the parent form before 14:00?', at: '10:42' }
    ] },
    { id: 'v2', clientId: 'CL-1042', who: 'Neha M.', role: 'Mother of Arnav M.', type: 'parent', unread: 1, time: '09:15', files: [], messages: [{ day: 'Today' }, { from: 'them', text: 'He seemed low after school yesterday. Could we talk about it before Thursday?', at: '09:15' }] },
    { id: 'v3', clientId: 'CL-1187', who: 'Ishita K.', role: 'Client · 19', type: 'client', unread: 0, time: 'Yesterday', files: [], messages: [{ day: 'Yesterday' }, { from: 'me', text: 'See you tomorrow at 11:30.', at: '18:05' }] },
    { id: 'v4', clientId: 'CL-1201', who: 'Kavita G.', role: 'Mother of Aditi G.', type: 'parent', unread: 0, time: 'Sat', files: ['praise-log-week2.jpg'], messages: [{ day: 'Saturday' }, { from: 'them', file: 'praise-log-week2.jpg', text: 'Photo', at: '11:20' }] },
    { id: 'v5', clientId: 'CL-1076', who: 'Sunil V.', role: 'Father of Naina V.', type: 'parent', unread: 0, time: 'Fri', files: [], messages: [{ day: 'Friday' }, { from: 'them', text: "Thank you, we'll try the bedtime story idea.", at: '17:40' }] }
  ];

  return {
    profile: {
      // name, title and photo are refreshed from counseller_profiles
      name, title: 'Counsellor', photo: '', practice: 'My practice', signature: name.replace(/^dr\.?\s+/i, '')
    },
    settings: {
      gcal: true, week: ['09:00', '19:00'], sat: ['09:00', '13:00'], gap: 10, maxPerDay: 7, leave: ['2026-12-25', '2027-01-01'],
      askPackage: true, notify: { reminders: true, messages: true, requests: true }
    },
    stats: { doneBefore: 56, vsLast: '+9 vs Nov', newClients: 5, newSessions: 7, finishing: 3, attendance: '94%', attendanceSub: '2 no-shows · 2 late cancels', renewed: 3, renewedOf: 4, slots: 37 },
    clients, sessions, notes, conversations,
    busy: [
      { date: TODAY, time: '12:30', dur: 60, label: 'Busy · Google' },
      { date: '2026-12-22', time: '13:00', dur: 60, label: 'Busy · Google' },
      { date: '2026-12-23', time: '09:00', dur: 110, label: 'Supervision · Google' },
      { date: '2027-01-25', time: '16:00', dur: 60, label: 'Busy · Google' }
    ],
    requests: [{ id: 'q1', sessionId: 'm5', toDate: '2026-12-22', toTime: '12:00', reason: 'school exam' }],
    drafts: [{
      id: 'pk1', clientId: 'CL-1210', kind: 'individual', bought: '20 Dec', pref: 'Mon evening',
      slots: ['2026-12-28', '2027-01-04', '2027-01-11', '2027-01-18', '2027-01-27', '2027-02-01', '2027-02-08']
        .map((date, i) => ({ n: i + 2, date, time: '16:00', moved: date === '2027-01-27' ? 'moved from Mon 25 Jan, busy' : '' }))
    }],
    followups: [
      { id: 'f1', clientId: 'CL-1042', title: 'Safety follow-up · Arnav M. (CL-1042)', due: 'Due today', tab: 'risk', action: 'Open', safety: true, done: false },
      { id: 'f2', clientId: R, title: 'Parent questionnaire not started · Pooja S. for Riya S.', due: 'Due 24 Dec', tab: 'assessments', action: 'Remind', done: false },
      { id: 'f3', clientId: R, title: 'Treatment plan review · Riya S.', due: 'Due 4 Jan', tab: 'plan', action: 'Open plan', done: false }
    ],
    earnings: {
      '2026-12': { label: 'December 2026', earned: 96400, sessions: 58, awaiting: 36400, awaitingSub: '₹18,200 approved · ₹18,200 pending', next: '31 Dec', rows: [
        ['21 Dec', 'CL-1031 · adolescent', 1200, 'Pending'], ['21 Dec', 'CL-1042 · parent', 1200, 'Pending'],
        ['19 Dec', 'CL-1150 · family, 90 min', 2100, 'Approved'], ['17 Dec', 'CL-1120 · no-show', 600, 'Approved']
      ], payouts: [['15 Dec 2026', '1–14 Dec', 54000]] },
      '2026-11': { label: 'November 2026', earned: 82400, sessions: 49, awaiting: 0, awaitingSub: 'Everything for November is paid', next: 'Paid 30 Nov', rows: [], payouts: [['30 Nov 2026', 'November', 74160]] }
    },
    accessLog: []
  };
}
