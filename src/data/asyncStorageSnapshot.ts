import AsyncStorage from '@react-native-async-storage/async-storage';
import type { SnapshotStore } from '../domain/types';

export function snapshotStore(key: string): SnapshotStore {
  return {
    read: () => AsyncStorage.getItem(key),
    write: value => AsyncStorage.setItem(key, value),
  };
}
