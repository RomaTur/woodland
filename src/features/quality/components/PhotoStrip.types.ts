import type { PhotoEvidence } from '../../../domain/quality/types';

export interface PhotoStripProps {
  photos: PhotoEvidence[];
  title?: string;
  testID?: string;
  disabled?: boolean;
  canAdd?: boolean;
  onAdd?: () => void;
  onRemove?: (photo: PhotoEvidence) => void;
}
