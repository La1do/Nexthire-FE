import type { Locale } from '../../../i18n/types';
import type { PublicCvTemplatePreset } from '../../../types/cvTemplatePreset.types';
import type { CanvasDocument } from '../../CvBuilderPage/canvas/canvas.types';
import {
  buildBuiltInCanvasDocument,
  CV_TEMPLATES,
  getBuiltInCvTemplate,
  getLocalizedBuiltInTemplateCopy,
} from '../../CvBuilderPage/canvas/templates';

export type CvTemplateCategory =
  | 'all'
  | 'it'
  | 'marketing'
  | 'sales'
  | 'hr';

export interface CvTemplateCatalogItem {
  id: string;
  name: string;
  description: string;
  thumbnail: string | null;
  canvas: CanvasDocument | null;
  accent?: string | null;
  categories: CvTemplateCategory[];
}

export type CatalogViewState =
  | {
      status: 'loading';
      items: [];
      isBuiltInFallback: false;
    }
  | {
      status: 'error';
      items: [];
      isBuiltInFallback: false;
    }
  | {
      status: 'ready';
      items: CvTemplateCatalogItem[];
      isBuiltInFallback: boolean;
    };

function firstLocalizedText(value: Record<Locale, string>, locale: string) {
  return value[locale as Locale] || value.vi || value.en || value.ja;
}

export function getBuiltInCatalogItems(
  locale: string = 'vi',
): CvTemplateCatalogItem[] {
  return CV_TEMPLATES.map((template) => {
    const copy = getLocalizedBuiltInTemplateCopy(template, locale);
    return {
      id: template.id,
      name: copy.name,
      description: copy.description,
      thumbnail: null,
      canvas: buildBuiltInCanvasDocument(template, locale),
      accent: template.accent,
      categories: ['all', ...template.categories],
    };
  });
}

export function toPublicCatalogItem(
  preset: PublicCvTemplatePreset,
  locale: string = 'vi',
): CvTemplateCatalogItem {
  const builtIn = getBuiltInCvTemplate(preset.key);
  const name = firstLocalizedText(preset.name, locale);
  const description = firstLocalizedText(preset.description, locale);

  return {
    id: preset.key,
    name,
    description,
    thumbnail: preset.thumbnailUrl || null,
    canvas:
      preset.canvas?.pages?.length
        ? preset.canvas
        : builtIn
          ? buildBuiltInCanvasDocument(builtIn, locale)
          : null,
    accent: preset.accent ?? builtIn?.accent ?? null,
    categories:
      preset.categories.length > 0
        ? (['all', ...preset.categories] as CvTemplateCategory[])
        : ['all'],
  };
}

export function resolveCatalogViewState({
  loading,
  error,
  data,
  locale,
}: {
  loading: boolean;
  error: unknown;
  data: PublicCvTemplatePreset[] | undefined;
  locale: string;
}): CatalogViewState {
  if (loading) {
    return { status: 'loading', items: [], isBuiltInFallback: false };
  }

  if (error || !Array.isArray(data)) {
    return { status: 'error', items: [], isBuiltInFallback: false };
  }

  if (data.length === 0) {
    return {
      status: 'ready',
      items: getBuiltInCatalogItems(locale),
      isBuiltInFallback: true,
    };
  }

  return {
    status: 'ready',
    items: data.map((preset) => toPublicCatalogItem(preset, locale)),
    isBuiltInFallback: false,
  };
}

export const CV_TEMPLATE_CATALOG: CvTemplateCatalogItem[] =
  getBuiltInCatalogItems('vi');

export const getCvTemplateCatalogItem = (
  templateId: string,
): CvTemplateCatalogItem | undefined =>
  CV_TEMPLATE_CATALOG.find(
    (template) =>
      template.id === templateId,
  );
