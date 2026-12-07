import { observePhotoAssets } from '../src/app/photoAssets';
import { WarehouseController } from '../src/data/controller';
import { LocalSyncSimulator } from '../src/data/simulator';
import { CRITERIA } from '../src/domain/quality/catalogue';
import type {
  InspectionFields,
  PhotoEvidence,
} from '../src/domain/quality/types';
import { createSeed } from '../src/domain/seed';

const at = '2026-11-16T09:00:00.000Z';

function photo(id: number): PhotoEvidence {
  const fileName = `photo_${String(id).padStart(16, '0')}.jpg`;
  return {
    fileName,
    uri: `file:///private/quality/${fileName}`,
    category: 'identity',
    caption: 'Образец',
    capturedAt: at,
  };
}

function fixture(existing: PhotoEvidence[]) {
  let value: string | null = null;
  let failWrite = false;
  let remoteValue: string | null = null;
  let sequence = 0;
  const store = {
    read: async () => value,
    write: async (next: string) => {
      if (failWrite) throw new Error('Storage unavailable');
      value = next;
    },
  };
  const simulator = new LocalSyncSimulator({
    read: async () => remoteValue,
    write: async next => {
      remoteValue = next;
    },
  });
  const controller = () =>
    new WarehouseController(store, simulator, createSeed, () => ({
      key: `photo-event-${++sequence}`,
      at,
    }));
  const files = new Set(existing.map(item => item.fileName));
  const assets = {
    reconcilePhotos: jest.fn(async (retained: string[]) => {
      for (const file of files) if (!retained.includes(file)) files.delete(file);
    }),
    updatePhotoReferences: jest.fn(async (_added: string[], removed: string[]) => {
      removed.forEach(file => files.delete(file));
    }),
  };
  return {
    controller,
    assets,
    simulator,
    files,
    failWrite: (fail: boolean) => (failWrite = fail),
    corrupt: () => (value = '{bad'),
  };
}

async function draft(
  controller: WarehouseController,
  subjectKey: string,
  photos: PhotoEvidence[],
) {
  await controller.execute({
    type: 'quality.start',
    subjectKind: 'job',
    subjectKey,
    inspector: 'Инспектор',
  });
  const item = controller.getSnapshot().inspections.at(-1)!;
  await controller.execute({
    type: 'quality.update',
    inspectionKey: item.key,
    patch: {
      inspectedQuantity: 1,
      processedOn: '2026-11-15',
      marking: 'ДЕМО',
      moisture: item.profile.moistureMin,
      length: item.profile.nominalLength,
      width: item.profile.nominalWidth,
      thickness: item.profile.nominalThickness,
      checks: Object.fromEntries(
        CRITERIA.map(({ id }) => [
          id,
          { verdict: 'pass', reasons: [], comment: '' },
        ]),
      ) as unknown as InspectionFields['checks'],
      photos,
    },
  });
  return item.key;
}

test('startup reconciles only after a validated load and keeps draft and signed photos', async () => {
  const signed = photo(1);
  const editable = photo(2);
  const abandoned = photo(3);
  const fixtureState = fixture([signed, editable, abandoned]);
  const first = fixtureState.controller();
  const inspectionKey = await draft(first, 'job-101', [signed]);
  await first.execute({
    type: 'quality.sign',
    inspectionKey,
    decision: 'released',
  });
  await draft(first, 'job-102', [editable]);

  const restarted = fixtureState.controller();
  observePhotoAssets(restarted, fixtureState.assets);
  expect(fixtureState.assets.reconcilePhotos).not.toHaveBeenCalled();

  await restarted.load();
  expect([...fixtureState.files]).toEqual([signed.fileName, editable.fileName]);
  await restarted.load();
  expect(fixtureState.assets.reconcilePhotos).toHaveBeenCalledTimes(1);
});

test('an unreadable snapshot leaves the photo store untouched', async () => {
  const saved = photo(1);
  const fixtureState = fixture([saved]);
  fixtureState.corrupt();
  const controller = fixtureState.controller();
  observePhotoAssets(controller, fixtureState.assets);

  await expect(controller.load()).rejects.toThrow(/snapshot/i);
  expect(fixtureState.files).toEqual(new Set([saved.fileName]));
  expect(fixtureState.assets.reconcilePhotos).not.toHaveBeenCalled();
});

test('startup leaves photos untouched until the initial seed write succeeds', async () => {
  const abandoned = photo(1);
  const fixtureState = fixture([abandoned]);
  const controller = fixtureState.controller();
  observePhotoAssets(controller, fixtureState.assets);
  fixtureState.failWrite(true);

  await expect(controller.load()).rejects.toThrow('Storage unavailable');
  expect(fixtureState.files.has(abandoned.fileName)).toBe(true);
  expect(fixtureState.assets.reconcilePhotos).not.toHaveBeenCalled();

  fixtureState.failWrite(false);
  await controller.load();
  expect(fixtureState.files.has(abandoned.fileName)).toBe(false);
});

test('reclaims a photo after the last durable reference is removed offline', async () => {
  const shared = photo(1);
  const fixtureState = fixture([shared]);
  const first = fixtureState.controller();
  const left = await draft(first, 'job-101', [shared]);
  const right = await draft(first, 'job-102', [shared]);
  const controller = fixtureState.controller();
  fixtureState.simulator.setMode('offline');
  observePhotoAssets(controller, fixtureState.assets);
  await controller.load();

  const remove = (inspectionKey: string) =>
    controller.execute({
      type: 'quality.update',
      inspectionKey,
      patch: { photos: [] },
    });
  await remove(left);
  fixtureState.failWrite(true);
  await expect(remove(right)).rejects.toThrow('Storage unavailable');
  expect(fixtureState.files.has(shared.fileName)).toBe(true);

  fixtureState.failWrite(false);
  await remove(right);
  expect(fixtureState.files.has(shared.fileName)).toBe(false);
  expect(fixtureState.assets.updatePhotoReferences).toHaveBeenCalledTimes(1);
  await expect(controller.sync()).rejects.toThrow(/недоступен/i);

  // The current exchange consumes envelope metadata and never reads photo bytes.
  fixtureState.simulator.setMode('online');
  await controller.sync();
  expect(controller.getSnapshot().outbox).toEqual([]);
});

test('the next load reclaims a file left after a durable removal', async () => {
  const saved = photo(1);
  const fixtureState = fixture([saved]);
  const first = fixtureState.controller();
  const inspectionKey = await draft(first, 'job-101', [saved]);
  const controller = fixtureState.controller();
  observePhotoAssets(controller, fixtureState.assets);
  await controller.load();

  fixtureState.assets.updatePhotoReferences.mockRejectedValueOnce(
    new Error('Cleanup failed'),
  );
  await controller.execute({
    type: 'quality.update',
    inspectionKey,
    patch: { photos: [] },
  });
  expect(fixtureState.files.has(saved.fileName)).toBe(true);

  const restarted = fixtureState.controller();
  observePhotoAssets(restarted, fixtureState.assets);
  await restarted.load();
  expect(fixtureState.files.has(saved.fileName)).toBe(false);
});
