import { FormSignatories, SchoolFormKey, SchoolState } from '../types/school';

export const DEFAULT_PRINCIPAL = 'Ferdinand L. Vinco Jr.';

/** The one school principal name used on every form. Set in Admin > Signatories. */
export const principalName = (state: SchoolState) => state.meta.signers?.principal?.trim() || DEFAULT_PRINCIPAL;

export const CLASS_PROGRAM_SIGNERS = [
  ['Prepared by', DEFAULT_PRINCIPAL, 'Secondary School Principal I'],
  ['Reviewed by', 'ANGELITO U. FELISILDA', 'East I District, PSDS'],
  ['Verified by', 'ROSALIO R. VITORILLO', 'SGOD Chief'],
  ['Verified by', 'JEAN S. MACASERO', 'CTD Chief'],
  ['Recommending Approval', 'AUDIE S. BORRES, CESO VI', 'Assistant Schools Division Superintendent'],
  ['Approved by', 'ROY ANGELO E. GAZO, CESO V', 'Schools Division Superintendent'],
];

export const classProgramSignatories = (state: SchoolState) =>
  (state.meta.classProgramSignatories ?? CLASS_PROGRAM_SIGNERS).map(([label, name, position]) =>
    [label, /principal/i.test(position) ? principalName(state) : name, position]);

export const leaveSigners = (state: SchoolState) => ({
  hrmo: state.meta.signers?.hrmo ?? 'ANGELA VINCENT T. CORRALES',
  asds: state.meta.signers?.asds ?? 'AUDIE S. BORRES',
});

export const lisPreparedBy = (state: SchoolState): string[] =>
  state.meta.lisPreparedBy ?? ['DEESA M. TORRECAMPO', 'LIS COORDINATOR, SHS'];

/** Saved signatories of one school form. The school head is always the principal. */
export function formSignatories(state: SchoolState, form: SchoolFormKey): FormSignatories {
  const saved = state.meta.formSignatories?.[form];
  return {
    headName: principalName(state),
    headTitle: saved?.headTitle || (form === 'SF5' ? 'School Head & SCC Chair' : 'School Head'),
    reviewers: [0, 1, 2].map((i) => saved?.reviewers?.[i] ?? ''),
    coChair: saved?.coChair ?? '',
  };
}
