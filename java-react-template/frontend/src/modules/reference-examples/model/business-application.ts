export interface ReferenceApplicationLine {
  name: string;
  quantity: number;
  unitPrice: number;
  usage: string;
}

export interface ReferenceApplicationDraft {
  title: string;
  owner: string;
  department: string;
  expectedDate: string;
  submitMode: 'draft' | 'review';
  lines: ReferenceApplicationLine[];
}

export const referenceApplicationDefaultDraft: ReferenceApplicationDraft = {
  title: '',
  owner: '',
  department: '',
  expectedDate: '',
  submitMode: 'draft',
  lines: [{ name: '', quantity: 1, unitPrice: 0, usage: '' }],
};
