import type { Job, StockLot } from '../../../domain/types';
import type { Inspection } from '../../../domain/quality/types';

export interface DocumentCardProps {
  job?: Job;
  lot?: StockLot;
  last?: Inspection;
  busy: boolean;
  onBack: () => void;
  onStart: () => void;
  onReport: () => void;
}
