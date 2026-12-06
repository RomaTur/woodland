import { useState } from 'react';
import { device } from '../../../device/native';
import type { PdfAsset } from '../../../device/types';
import { toNativeReport } from '../../../domain/quality/report';
import type { CriterionId, PhotoEvidence } from '../../../domain/quality/types';
import type { InspectionFilesOptions } from './inspection.types';

export function useInspectionFiles({
  item,
  stale,
  editable,
  perform,
  patchInspection,
  setMessage,
}: InspectionFilesOptions) {
  const [category, setCategory] = useState<CriterionId>('identity');
  const [categoryPicker, setCategoryPicker] = useState(false);
  const [caption, setCaption] = useState('');
  const [pdf, setPdf] = useState<PdfAsset | null>(null);
  const photograph = (target: CriterionId = category, description = caption) =>
    perform(async () => {
      if (stale || item.photos.length >= 20 || !editable) return;
      const photo = await device.capturePhoto();
      if (!photo) {
        setMessage('Съёмка отменена.');
        return;
      }
      let attached: boolean | undefined = false;
      try {
        await device.beginPhotoAttachment(photo.fileName);
        attached = undefined;
        attached = await patchInspection({
          photos: [
            ...item.photos,
            {
              fileName: photo.fileName,
              uri: photo.uri,
              category: target,
              caption: description.trim(),
              capturedAt: new Date().toISOString(),
            },
          ],
        });
      } finally {
        // An unexpected storage rejection can leave the durable outcome unknown.
        if (attached !== undefined) {
          try {
            await device.finishPhotoCapture(photo.fileName, attached);
          } catch {
            /* Startup reconciles the file against the saved inspections. */
          }
        }
      }
      if (attached) {
        if (description === caption) setCaption('');
        setMessage('Фотография добавлена.');
      }
    });
  const removePhoto = (photo: PhotoEvidence) =>
    perform(async () => {
      if (!editable || stale) return;
      await patchInspection({
        photos: item.photos.filter(p => p.fileName !== photo.fileName),
      });
    });
  const exportPdf = () =>
    perform(async () => {
      setPdf(await device.createPdf(JSON.stringify(toNativeReport(item))));
    });
  return {
    photograph,
    removePhoto,
    pdf,
    exportPdf,
    openReport: () => pdf && perform(() => device.openReport(pdf.fileName)),
    printReport: () => pdf && perform(() => device.printReport(pdf.fileName)),
    shareReport: () => pdf && perform(() => device.shareReport(pdf.fileName)),
    caption,
    setCaption,
    category,
    categoryPicker,
    openCategoryPicker: () => setCategoryPicker(true),
    closeCategoryPicker: () => setCategoryPicker(false),
    selectCategory: (value: CriterionId) => {
      setCategory(value);
      setCategoryPicker(false);
    },
  };
}
