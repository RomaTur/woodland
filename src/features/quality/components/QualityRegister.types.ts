import type { RegisterRow, SubjectKind } from '../register';

export interface QualityRegisterProps {
  kind: SubjectKind;
  history: boolean;
  query: string;
  rows: RegisterRow[];
  total: number;
  busy: boolean;
  onTabChange: (tab: SubjectKind | 'history') => void;
  onQueryChange: (value: string) => void;
  onDocument: (key: string) => void;
  onReport: (key: string) => void;
  onMore: () => void;
}
