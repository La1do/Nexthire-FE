import type { PublicCvTemplatePreset } from '../../../../types/cvTemplatePreset.types';
import type { CanvasPage } from '../canvas.types';
import {
  CV_TEMPLATES,
  getLocalizedBuiltInTemplateCopy,
} from '../templates';

export type BuilderTemplate = {
  id: string;
  name: string;
  description: string;
  accent: string;
  build: () => CanvasPage[];
};

export type BuilderTemplatesPanelState =
  | { status: 'loading'; templates: [] }
  | { status: 'error'; templates: [] }
  | { status: 'ready'; templates: BuilderTemplate[] };

const clonePages = (pages: CanvasPage[]): CanvasPage[] =>
  JSON.parse(JSON.stringify(pages)) as CanvasPage[];

const normalizePages = (pages: CanvasPage[]): CanvasPage[] =>
  pages.map((page, index) => ({
    ...page,
    id: page.id || `template-page-${index + 1}`,
    background: page.background || '#ffffff',
    elements: Array.isArray(page.elements) ? page.elements : [],
  }));

const localizedText = (
  value: Record<'vi' | 'en' | 'ja', string> | undefined,
  locale: string,
) => {
  if (!value || typeof value !== 'object') {
    return '';
  }
  return value[locale as 'vi' | 'en' | 'ja'] || value.vi || value.en || value.ja || '';
};

const toBuilderTemplate = (
  preset: PublicCvTemplatePreset,
  locale: string,
): BuilderTemplate | null => {
  if (
    !preset ||
    typeof preset !== 'object' ||
    !Array.isArray(preset.canvas?.pages) ||
    preset.canvas.pages.length === 0
  ) {
    return null;
  }

  const pages = normalizePages(preset.canvas.pages);
  return {
    id: preset.key,
    name: localizedText(preset.name, locale),
    description: localizedText(preset.description, locale),
    accent: preset.accent ?? '#2563eb',
    build: () => clonePages(pages),
  };
};

export function resolveBuilderTemplatesPanelState({
  loading,
  error,
  data,
  locale,
}: {
  loading: boolean;
  error: unknown;
  data: PublicCvTemplatePreset[] | undefined;
  locale: string;
}): BuilderTemplatesPanelState {
  if (loading) {
    return { status: 'loading', templates: [] };
  }

  if (error || !Array.isArray(data)) {
    return { status: 'error', templates: [] };
  }

  if (data.length === 0) {
    return {
      status: 'ready',
      templates: CV_TEMPLATES.map((template) => {
        const copy = getLocalizedBuiltInTemplateCopy(template, locale);
        return {
          id: template.id,
          name: copy.name,
          description: copy.description,
          accent: template.accent,
          build: template.build,
        };
      }),
    };
  }

  const remoteTemplates = data
    .map((preset) => toBuilderTemplate(preset, locale))
    .filter((preset): preset is BuilderTemplate => Boolean(preset));

  if (remoteTemplates.length === 0) {
    return { status: 'error', templates: [] };
  }

  return { status: 'ready', templates: remoteTemplates };
}
