import type { DepEdCalendarEntry, DepEdBlockKind } from '../types/school';

// SHS dates for Term 3, SY 2026-2027 (DepEd Order 009, s. 2026 calendar)
const e = (n: number, title: string, startDate: string, endDate = startDate, kind: DepEdBlockKind = 'instructional'): DepEdCalendarEntry =>
  ({ id: `do9-t3-${n}`, title, startDate, endDate, kind });

export const SHS_TERM3: DepEdCalendarEntry[] = [
  e(1, 'Start of Term 3', '2027-01-04'),
  e(2, 'Term 3: First Summative Test', '2027-01-25'),
  e(3, 'Start of Early Registration (incoming Grade 11 and transferees)', '2027-01-30'),
  e(4, 'Term 3: Second Summative Test', '2027-02-16'),
  e(5, 'Term 3 Examination: Grade 12', '2027-03-15', '2027-03-16'),
  e(6, 'Grade 12: Computation of Grades, School Forms and Deliberation', '2027-03-17', '2027-03-23'),
  e(7, 'Term 3 Examination: Grade 11', '2027-03-22', '2027-03-23'),
  e(8, 'Announcement of Academic Excellence Awardees (Grade 12)', '2027-03-24'),
  e(9, 'End-of-Term Block', '2027-03-24', '2027-04-08', 'end_of_term'),
  e(10, 'INSET (April 2)', '2027-04-02', '2027-04-02', 'end_of_term'),
  e(11, 'INSET (April 5)', '2027-04-05', '2027-04-05', 'end_of_term'),
  e(12, 'End-of-School-Year Rites', '2027-04-06', '2027-04-07', 'end_of_term'),
  e(13, 'PTA Meeting, Report Cards, End of Term 3', '2027-04-08', '2027-04-08', 'end_of_term'),
];

export const SHS_HOLIDAYS = [
  ['2027-02-06', 'Chinese New Year', 'Special Non-Working'],
  ['2027-03-25', 'Maundy Thursday', 'Regular'],
  ['2027-03-26', 'Good Friday', 'Regular'],
  ['2027-03-27', 'Black Saturday', 'Special Non-Working'],
] as const;
