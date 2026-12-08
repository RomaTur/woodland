import React, { Profiler } from 'react';
import { Provider } from 'react-redux';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { createSeed } from '../src/domain/seed';
import { History } from '../src/features/activity/HistoryScreen';
import { executeCommand } from '../src/state/warehouse/actions';
import { errorCleared, snapshotSaved } from '../src/state/warehouse/slice';
import { createWarehouseStore } from '../src/state/warehouse/store';

test('operation status and unrelated revisions leave the activity screen unchanged', async () => {
  const seed = createSeed();
  const store = createWarehouseStore({
    load: async () => seed,
    getSnapshot: () => seed,
    subscribe: () => () => {},
    execute: async () => {
      throw new Error('Запись недоступна');
    },
    sync: async () => {},
  });
  store.dispatch(snapshotSaved(seed));
  const render = jest.fn();
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      <Provider store={store}>
        <Profiler id="activity" onRender={render}>
          <History />
        </Profiler>
      </Provider>,
    );
  });
  expect(render).toHaveBeenCalledTimes(1);
  await act(async () => {
    await store.dispatch(
      executeCommand({ type: 'begin', jobKey: seed.jobs[0].key }),
    );
  });
  await act(async () => {
    store.dispatch(errorCleared());
    store.dispatch(snapshotSaved({ ...seed, revision: seed.revision + 1 }));
  });
  expect(render).toHaveBeenCalledTimes(1);
  await act(async () => {
    store.dispatch(
      snapshotSaved({
        ...seed,
        activity: [
          {
            key: 'activity-1',
            jobKey: seed.jobs[0].key,
            at: '2026-01-10T12:00:00.000Z',
            description: 'Начат подбор',
          },
        ],
      }),
    );
  });
  expect(render).toHaveBeenCalledTimes(2);
  expect(
    tree.root.findAllByProps({ testID: 'latest-activity' }).length,
  ).toBeGreaterThan(0);
  await act(async () => tree.unmount());
});
