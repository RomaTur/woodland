import React, { useEffect, useRef, useState } from 'react';
import Animated, { FadeIn, ReduceMotion } from 'react-native-reanimated';
import {
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import type { PhotoEvidence } from '../../../domain/quality/types';
import { CRITERIA } from '../../../domain/quality/catalogue';
import { palette, styles } from '../../../shared/ui';
import { Icon } from '../../../shared/ui/Icon';
import { photoStyles } from './PhotoStrip.styles';
import type { PhotoStripProps } from './PhotoStrip.types';

const photoEntrance = FadeIn.duration(180).reduceMotion(ReduceMotion.System);

export function PhotoStrip({
  photos,
  title,
  testID = 'photo-strip',
  disabled = false,
  canAdd = true,
  onAdd,
  onRemove,
}: PhotoStripProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const selectedIndex = photos.findIndex(photo => photo.fileName === selected);
  const current = photos[selectedIndex];
  const previousPhotos = useRef(photos);
  const addedPhotoNames = new Set(
    photos
      .filter(
        photo =>
          !previousPhotos.current.some(
            previous => previous.fileName === photo.fileName,
          ),
      )
      .map(photo => photo.fileName),
  );
  useEffect(() => {
    previousPhotos.current = photos;
  }, [photos]);
  useEffect(() => {
    if (selected !== null && selectedIndex < 0) setSelected(null);
  }, [selected, selectedIndex]);
  const confirmRemove = (photo: PhotoEvidence) => {
    if (disabled || !onRemove) return;
    Alert.alert(
      'Удалить фото?',
      photo.caption || 'Фото будет удалено из этой проверки.',
      [
        { text: 'Отмена', style: 'cancel' },
        {
          text: 'Удалить',
          style: 'destructive',
          onPress: () => onRemove(photo),
        },
      ],
    );
  };
  return (
    <View testID={testID}>
      {title && <Text style={styles.muted}>{title}</Text>}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={photoStyles.strip}
        contentContainerStyle={photoStyles.thumbnails}
      >
        {photos.map((photo, index) => (
          <Animated.View
            key={photo.fileName}
            style={photoStyles.thumbnailWrap}
            entering={
              addedPhotoNames.has(photo.fileName) ? photoEntrance : undefined
            }
          >
            <Pressable
              testID={testID + '-photo-' + index}
              accessibilityRole="button"
              accessibilityState={{ disabled }}
              disabled={disabled}
              accessibilityLabel={
                'Открыть фото ' +
                (index + 1) +
                ': ' +
                (photo.caption || categoryTitle(photo))
              }
              onPress={() => setSelected(photo.fileName)}
              style={photoStyles.thumbnailButton}
            >
              <Image
                source={{ uri: photo.uri }}
                style={photoStyles.thumbnail}
                resizeMode="cover"
                accessible={false}
              />
            </Pressable>
            {onRemove && (
              <Pressable
                testID={testID + '-remove-' + index}
                accessibilityRole="button"
                accessibilityLabel={
                  'Удалить фото ' +
                  (index + 1) +
                  ': ' +
                  (photo.caption || categoryTitle(photo))
                }
                accessibilityState={{ disabled }}
                disabled={disabled}
                onPress={() => confirmRemove(photo)}
                style={photoStyles.remove}
              >
                <View
                  style={[photoStyles.removeIcon, disabled && { opacity: 0.5 }]}
                >
                  <Icon name="close" size={16} color={palette.ink} />
                </View>
              </Pressable>
            )}
          </Animated.View>
        ))}
        {onAdd && (
          <Pressable
            testID={testID + '-add'}
            accessibilityRole="button"
            accessibilityLabel="Добавить фото"
            accessibilityHint={
              canAdd ? 'Открыть камеру' : 'Достигнут лимит фотографий'
            }
            accessibilityState={{ disabled: disabled || !canAdd }}
            disabled={disabled || !canAdd}
            onPress={onAdd}
            style={({ pressed }) => [
              photoStyles.add,
              pressed && photoStyles.addPressed,
              (disabled || !canAdd) && photoStyles.addDisabled,
            ]}
          >
            <Icon name="camera" />
            <Text style={photoStyles.addText}>Добавить</Text>
          </Pressable>
        )}
        {!photos.length && !onAdd && (
          <Text style={styles.muted}>Фотографий пока нет</Text>
        )}
      </ScrollView>
      {current && (
        <Modal animationType="fade" onRequestClose={() => setSelected(null)}>
          <SafeAreaProvider>
            <SafeAreaView testID="photo-preview" style={photoStyles.preview}>
              <View style={photoStyles.previewHeader}>
                <Text style={photoStyles.previewTitle}>
                  Фото {selectedIndex + 1} из {photos.length}
                </Text>
                <Pressable
                  testID="photo-preview-close"
                  accessibilityRole="button"
                  accessibilityLabel="Закрыть фото"
                  onPress={() => setSelected(null)}
                  style={photoStyles.previewAction}
                >
                  <Icon name="close" color={palette.white} />
                </Pressable>
              </View>
              <Image
                testID="photo-preview-image"
                accessibilityLabel={current.caption || categoryTitle(current)}
                source={{ uri: current.uri }}
                style={photoStyles.previewImage}
                resizeMode="contain"
              />
              <View style={photoStyles.previewFooter}>
                <Pressable
                  testID="photo-preview-previous"
                  accessibilityRole="button"
                  accessibilityLabel="Предыдущее фото"
                  accessibilityState={{ disabled: selectedIndex === 0 }}
                  disabled={selectedIndex === 0}
                  onPress={() =>
                    setSelected(photos[selectedIndex - 1].fileName)
                  }
                  style={[
                    photoStyles.previewAction,
                    selectedIndex === 0 && { opacity: 0.35 },
                  ]}
                >
                  <Icon name="chevron-left" color={palette.white} />
                </Pressable>
                <ScrollView
                  style={photoStyles.caption}
                  contentContainerStyle={photoStyles.captionContent}
                >
                  {!!current.caption && (
                    <Text style={photoStyles.captionText}>
                      {current.caption}
                    </Text>
                  )}
                  <Text style={photoStyles.metadata}>
                    {categoryTitle(current)} · {captureDate(current.capturedAt)}
                  </Text>
                </ScrollView>
                <Pressable
                  testID="photo-preview-next"
                  accessibilityRole="button"
                  accessibilityLabel="Следующее фото"
                  accessibilityState={{
                    disabled: selectedIndex === photos.length - 1,
                  }}
                  disabled={selectedIndex === photos.length - 1}
                  onPress={() =>
                    setSelected(photos[selectedIndex + 1].fileName)
                  }
                  style={[
                    photoStyles.previewAction,
                    selectedIndex === photos.length - 1 && { opacity: 0.35 },
                  ]}
                >
                  <Icon name="chevron-right" color={palette.white} />
                </Pressable>
              </View>
            </SafeAreaView>
          </SafeAreaProvider>
        </Modal>
      )}
    </View>
  );
}

function categoryTitle(photo: PhotoEvidence) {
  return (
    CRITERIA.find(criterion => criterion.id === photo.category)?.title ??
    photo.category
  );
}
function captureDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Дата не указана';
  return date.toLocaleString('ru-RU', {
    timeZone: 'Europe/Moscow',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
