import type { Command, Envelope } from '../domain/types';
import { validateQualityCommand } from '../domain/quality/validation';
import {
  integer,
  record,
  requireValue,
  text,
  timestamp,
  validateLot,
} from './schema';

export function validateCommand(value: unknown): asserts value is Command {
  const command = record(value, 'command');
  switch (command.type) {
    case 'quality.start':
    case 'quality.update':
    case 'quality.sign':
      try {
        validateQualityCommand(command);
      } catch {
        throw new Error('Invalid snapshot: quality command');
      }
      break;
    case 'begin':
    case 'finishPicking':
    case 'dispatch':
      text(command.jobKey, 'command.jobKey');
      break;
    case 'count':
      text(command.jobKey, 'command.jobKey');
      text(command.lineKey, 'command.lineKey');
      integer(command.quantity, 'command.quantity');
      text(command.note, 'command.note', true);
      break;
    case 'pack':
      text(command.jobKey, 'command.jobKey');
      text(command.label, 'command.label');
      integer(command.massGrams, 'command.massGrams', 1);
      break;
    case 'receive':
      validateLot(command.lot, 'command.lot', false);
      break;
    case 'adjust':
      text(command.lotKey, 'command.lotKey');
      integer(command.quantity, 'command.quantity');
      text(command.reason, 'command.reason');
      break;
    default:
      throw new Error('Invalid snapshot: unknown command type');
  }
}

export function validateEnvelope(value: unknown): asserts value is Envelope {
  const item = record(value, 'outbox item');
  text(item.key, 'outbox.key');
  integer(item.baseRevision, 'outbox.baseRevision');
  integer(item.revision, 'outbox.revision', 1);
  requireValue(
    item.revision === item.baseRevision + 1,
    'outbox revision sequence',
  );
  timestamp(item.at, 'outbox.at');
  integer(item.attempts, 'outbox.attempts');
  requireValue(
    item.state === 'pending' || item.state === 'conflict',
    'outbox.state',
  );
  validateCommand(item.command);
}
