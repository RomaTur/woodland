import { snapshotStore } from '../data/asyncStorageSnapshot';
import { WarehouseController } from '../data/controller';
import { LocalSyncSimulator } from '../data/simulator';
import { device } from '../device/native';
import { createSeed } from '../domain/seed';
import { observePhotoAssets } from './photoAssets';

export const simulator = new LocalSyncSimulator(
  snapshotStore('woodland.remote.v1'),
);
export const controller = new WarehouseController(
  snapshotStore('woodland.warehouse.v1'),
  simulator,
  createSeed,
);
observePhotoAssets(controller, device);
