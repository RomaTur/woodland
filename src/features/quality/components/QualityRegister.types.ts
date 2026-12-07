import type { RegisterRow, SubjectKind } from '../register';
import type { RegisterScanActions } from '../registerScan';

export interface QualityRegisterProps {
  kind: SubjectKind;
  history: boolean;
  query: string;
  rows: RegisterRow[];
  total: number;
  busy: boolean;
  scanner?: RegisterScanActions;
  onTabChange: (tab: SubjectKind | 'history') => void;
  onQueryChange: (value: string) => void;
  onDocument: (key: string) => void;
  onReport: (key: string) => void;
  onMore: () => void;
}
