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
