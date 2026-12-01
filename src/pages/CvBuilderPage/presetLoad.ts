import axios from 'axios';

import { getApiErrorCode } from '../../lib/api/apiError';
import type { PublicCvTemplatePreset } from '../../types/cvTemplatePreset.types';
import {
  CANVAS_PAGE_HEIGHT,
  CANVAS_PAGE_WIDTH,
  genId,
  type CanvasDocument,
} from './canvas/canvas.types';
import {
  getBuiltInCvTemplate,
  getLocalizedBuiltInTemplateCopy,
  type CvTemplate,
} from './canvas/templates';

export type PresetSelectionResolution =
  | { kind: 'document'; document: CanvasDocument }
  | { kind: 'built-in'; template: CvTemplate; name: string }
  | { kind: 'not-found' }
  | { kind: 'error' };

export type RoutePresetLoadOutcome =
  | { action: 'loaded'; document: CanvasDocument }
  | { action: 'confirm-replace'; document: CanvasDocument; templateName: string }
  | { action: 'error'; errorKind: 'not-found' | 'load-failed' };

function firstLocalizedText(
  value: Record<'vi' | 'en' | 'ja', string>,
  locale: string,
) {
  return value[locale as 'vi' | 'en' | 'ja'] || value.vi || value.en || value.ja;
}

export function normalizePresetDocument(
  document: CanvasDocument,
  name: string,
): CanvasDocument {
  return {
    ...document,
    id: genId('doc'),
    name: document.name || name,
    pageSize: {
      width: document.pageSize?.width ?? CANVAS_PAGE_WIDTH,
      height: document.pageSize?.height ?? CANVAS_PAGE_HEIGHT,
    },
    pages: document.pages.map((page, index) => ({
      ...page,
      id: page.id || `template-page-${index + 1}`,
      background: page.background || '#ffffff',
      elements: Array.isArray(page.elements)
        ? (JSON.parse(
            JSON.stringify(page.elements),
          ) as CanvasDocument['pages'][number]['elements'])
        : [],
    })),
  };
}

export function buildRouteTemplateDocument(
  resolution: Extract<PresetSelectionResolution, { kind: 'document' | 'built-in' }>,
): CanvasDocument {
  if (resolution.kind === 'document') {
    return normalizePresetDocument(resolution.document, resolution.document.name);
  }

  return {
    id: genId('doc'),
    name: resolution.name,
    pageSize: {
      width: CANVAS_PAGE_WIDTH,
      height: CANVAS_PAGE_HEIGHT,
    },
    pages: resolution.template.build(),
  };
}

export function hasCanvasContent(
  document: CanvasDocument | null | undefined,
): boolean {
  return Boolean(document?.pages?.some((page) => page.elements.length > 0));
}

export function resolveRoutePresetLoadOutcome({
  resolution,
  currentDocument,
}: {
  resolution: PresetSelectionResolution;
  currentDocument: CanvasDocument | null | undefined;
}): RoutePresetLoadOutcome {
  if (resolution.kind === 'not-found') {
    return { action: 'error', errorKind: 'not-found' };
  }

  if (resolution.kind === 'error') {
    return { action: 'error', errorKind: 'load-failed' };
  }

  const nextDocument = buildRouteTemplateDocument(resolution);
  if (hasCanvasContent(currentDocument)) {
    return {
      action: 'confirm-replace',
      document: nextDocument,
      templateName: nextDocument.name,
    };
  }

  return {
    action: 'loaded',
    document: nextDocument,
  };
}

export function isPresetNotFoundError(error: unknown): boolean {
  if (axios.isAxiosError(error) && error.response?.status === 404) {
    return true;
  }

  if (
    typeof error === 'object' &&
    error !== null &&
    'response' in error &&
    typeof (error as { response?: { status?: unknown } }).response?.status ===
      'number' &&
    (error as { response: { status: number } }).response.status === 404
  ) {
    return true;
  }

  return getApiErrorCode(error) === 'CV_TEMPLATE_PRESET.NOT_FOUND';
}

export function resolveTemplateSelectionResult({
  templateId,
  preset,
  error,
  locale,
}: {
  templateId: string;
  preset?: PublicCvTemplatePreset;
  error?: unknown;
  locale: string;
}): PresetSelectionResolution {
  const localTemplate = getBuiltInCvTemplate(templateId);

  if (preset) {
    if (preset.canvas?.pages?.length) {
      return {
        kind: 'document',
        document: normalizePresetDocument(
          preset.canvas,
          firstLocalizedText(preset.name, locale),
        ),
      };
    }

    if (localTemplate) {
      return {
        kind: 'built-in',
        template: localTemplate,
        name: getLocalizedBuiltInTemplateCopy(localTemplate, locale).name,
      };
    }

    return { kind: 'error' };
  }

  if (isPresetNotFoundError(error)) {
    if (localTemplate) {
      return {
        kind: 'built-in',
        template: localTemplate,
        name: getLocalizedBuiltInTemplateCopy(localTemplate, locale).name,
      };
    }
    return { kind: 'not-found' };
  }

  return { kind: 'error' };
}
