import { FormSignatories, SchoolFormKey, SchoolState } from '../types/school';

/** Saved signatories of one school form, with the school head filled in when none was set. */
export function formSignatories(state: SchoolState, form: SchoolFormKey): FormSignatories {
  const saved = state.meta.formSignatories?.[form];
  const principal = state.signatories.find((s) => s.role === 'School Principal');
  return {
    headName: saved?.headName || principal?.name || state.meta.principalName || '',
    headTitle: saved?.headTitle || (form === 'SF5' ? 'School Head & SCC Chair' : 'School Head'),
    reviewers: [0, 1, 2].map((i) => saved?.reviewers?.[i] ?? ''),
    coChair: saved?.coChair ?? '',
  };
}
