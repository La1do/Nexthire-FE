import type { Locale } from '../../i18n/types';
import type { CvTemplatePresetCategory } from '../../types/cvTemplatePreset.types';
import { genId, type CanvasDocument } from '../CvBuilderPage/canvas/canvas.types';
import {
  buildBuiltInCanvasDocument,
  getBuiltInCvTemplate,
  getLocalizedBuiltInTemplateCopy,
} from '../CvBuilderPage/canvas/templates';
import { getCvTemplateUiMessages } from '../_components/cv-templates/cvTemplateMessages';
import { generateTemplateKey } from './cvTemplateKey';

export type AdminStarterId = 'blank' | 'professional' | 'minimal' | 'modern';

export const ADMIN_STARTER_IDS: readonly AdminStarterId[] = [
  'blank',
  'professional',
  'minimal',
  'modern',
];

export type TemplateDraft = {
  key: string;
  defaultName: string;
  defaultDescription: string;
  name: Record<Locale, string>;
  description: Record<Locale, string>;
  categories: CvTemplatePresetCategory[];
  accent: string;
  thumbnailUrl: string;
  sortOrder: string;
  canvasText: string;
};

export function createBlankCanvas(name = 'Untitled template'): CanvasDocument {
  return {
    id: genId('doc'),
    name,
    pageSize: { width: 794, height: 1123 },
    pages: [
      {
        id: genId('page'),
        background: '#ffffff',
        elements: [],
      },
    ],
  };
}

export function createBlankDraft(): TemplateDraft {
  const canvas = createBlankCanvas();
  return {
    key: generateTemplateKey(),
    defaultName: '',
    defaultDescription: '',
    name: { vi: '', en: '', ja: '' },
    description: { vi: '', en: '', ja: '' },
    categories: [],
    accent: '#2563eb',
    thumbnailUrl: '',
    sortOrder: '0',
    canvasText: JSON.stringify(canvas, null, 2),
  };
}

export function createStarterDraft(
  starterId: AdminStarterId,
  locale: string,
): TemplateDraft {
  if (starterId === 'blank') {
    return createBlankDraft();
  }

  const template = getBuiltInCvTemplate(starterId);
  if (!template) {
    return createBlankDraft();
  }

  const localized = getLocalizedBuiltInTemplateCopy(template, locale);
  const canvas = buildBuiltInCanvasDocument(template, locale);

  return {
    key: generateTemplateKey(template.id),
    defaultName: localized.name,
    defaultDescription: localized.description,
    name: { ...template.nameI18n },
    description: { ...template.descriptionI18n },
    categories: [...template.categories],
    accent: template.accent,
    thumbnailUrl: '',
    sortOrder: String(template.sortOrder),
    canvasText: JSON.stringify(canvas, null, 2),
  };
}

export function getStarterOptionMeta(
  starterId: AdminStarterId,
  locale: string,
) {
  const uiMessages = getCvTemplateUiMessages(locale);

  if (starterId === 'blank') {
    return {
      id: starterId,
      title: uiMessages.adminStarters.blankName,
      description: uiMessages.adminStarters.blankDescription,
      accent: '#64748b',
      canvas: null as CanvasDocument | null,
    };
  }

  const template = getBuiltInCvTemplate(starterId);
  if (!template) {
    return {
      id: starterId,
      title: starterId,
      description: '',
      accent: '#2563eb',
      canvas: null as CanvasDocument | null,
    };
  }

  const localized = getLocalizedBuiltInTemplateCopy(template, locale);
  return {
    id: starterId,
    title: localized.name,
    description: localized.description,
    accent: template.accent,
    canvas: buildBuiltInCanvasDocument(template, locale),
  };
}
