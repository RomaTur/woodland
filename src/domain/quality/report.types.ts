export type NativeReportDocument = {
  passport: { label: string; value: string }[];
  measurements: { label: string; measured: string; expected: string }[];
  criteria: {
    group: string;
    title: string;
    status: 'pending' | 'pass' | 'fail';
    findings: string;
    comment: string;
  }[];
  conclusion: string;
  decision: string;
  notice: string;
};
export type NativeReportInput = {
  title: string;
  lines: string[];
  photos: { fileName: string; caption: string; group: string }[];
  document: NativeReportDocument;
};
