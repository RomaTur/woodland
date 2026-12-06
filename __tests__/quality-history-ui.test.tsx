import React from 'react';
import { Dimensions, FlatList, Text } from 'react-native';
import { act, create } from 'react-test-renderer';
import { Quality } from '../src/features/quality/QualityScreen';
import { useWarehouse } from '../src/state/warehouse/useWarehouse';
import { createSeed } from '../src/domain/seed';
import { execute } from '../src/domain/engine';
jest.mock('../src/state/warehouse/useWarehouse', () => ({
  useWarehouse: jest.fn(),
}));
jest.mock('../src/features/session/AuthGate', () => ({
  useInspector: () => ({ name: 'Демо' }),
}));
afterEach(() => jest.restoreAllMocks());

test.each([700, 1024])(
  'windows history rows and finds older inspections of dispatched orders at %i dp',
  async width => {
    const dimensions = Dimensions.get('window');
    jest.spyOn(Dimensions, 'get').mockReturnValue({ ...dimensions, width });
    const initial = createSeed();
    const state = execute(
      initial,
      {
        type: 'quality.start',
        subjectKind: 'job',
        subjectKey: 'job-101',
        inspector: 'Демо',
      },
      { key: 'history-1', at: '2026-11-16T09:00:00.000Z', expectedRevision: 0 },
    );
    state.jobs[0].stage = 'dispatched';
    state.inspections = Array.from({ length: 24 }, (_, i) => ({
      ...state.inspections[0],
      key: 'archive-' + i,
      reference: 'ARCHIVE-' + i,
    }));
    (useWarehouse as jest.Mock).mockReturnValue({
      state,
      busy: false,
      run: jest.fn(),
    });
    let tree: ReturnType<typeof create>;
    await act(async () => {
      tree = create(<Quality onDirty={() => {}} />);
    });
    const control = (id: string, prop = 'onPress') =>
      tree!.root
        .findAll(
          node =>
            node.props.testID === id && typeof node.props[prop] === 'function',
        )
        .at(-1);
    await act(async () => control('quality-history')!.props.onPress());
    const wide = width >= 840;
    expect(tree!.root.findByType(FlatList).props.stickyHeaderIndices).toEqual(
      wide ? [1] : undefined,
    );
    const hasColumnHeader = tree!.root
      .findAllByType(Text)
      .some(node => node.props.children === 'Документ');
    expect(hasColumnHeader).toBe(wide);
    const mountedRows = new Set(
      tree!.root
        .findAll(node => node.props.testID?.startsWith('history-archive-'))
        .map(node => node.props.testID),
    );
    expect(mountedRows.size).toBeGreaterThan(0);
    expect(mountedRows.size).toBeLessThan(20);

    const more = control('history-more');
    expect(more).toBeDefined();
    await act(async () => more!.props.onPress());
    expect(control('history-more')).toBeUndefined();

    await act(async () =>
      control('history-search', 'onChangeText')!.props.onChangeText(
        'ARCHIVE-0',
      ),
    );
    expect(control('history-archive-0')).toBeDefined();
    expect(control('history-archive-23')).toBeUndefined();

    await act(async () =>
      control('history-search', 'onChangeText')!.props.onChangeText(''),
    );
    expect(control('history-more')).toBeDefined();
    await act(async () => tree!.unmount());
  },
);
