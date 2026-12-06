import type { Assessment, CriterionId } from '../../../domain/quality/types';

export interface CriterionModalProps {
  id: CriterionId;
  value: Assessment;
  busy: boolean;
  onClose: () => void;
  onSave: (value: Assessment) => Promise<boolean>;
}
