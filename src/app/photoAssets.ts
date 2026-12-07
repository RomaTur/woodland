import type { WoodlandDevicePort } from '../device/types';
import type { WarehouseRuntime } from '../state/warehouse/runtime.types';

/** Subscribe before loading, so every notification represents a durable snapshot. */
export function observePhotoAssets(
  runtime: Pick<WarehouseRuntime, 'getSnapshot' | 'subscribe'>,
  assets: Pick<WoodlandDevicePort, 'reconcilePhotos' | 'updatePhotoReferences'>,
) {
  let retained: Set<string> | undefined;
  return runtime.subscribe(() => {
    // The simulator exchanges envelope metadata. Only inspections own photo bytes.
    const current = new Set(
      runtime.getSnapshot().inspections.flatMap(inspection =>
        inspection.photos.map(photo => photo.fileName),
      ),
    );
    const previous = retained;
    retained = current;
    let cleanup: Promise<void>;
    if (previous) {
      const added = [...current].filter(name => !previous.has(name));
      const removed = [...previous].filter(name => !current.has(name));
      if (added.length === 0 && removed.length === 0) return;
      cleanup = assets.updatePhotoReferences(added, removed);
    } else {
      cleanup = assets.reconcilePhotos([...current]);
    }
    cleanup.catch(() => {
      /* A cold start can retry cleanup without affecting warehouse access. */
    });
  });
}
