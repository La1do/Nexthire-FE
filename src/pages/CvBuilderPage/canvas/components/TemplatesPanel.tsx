import { useMemo, useState } from 'react';
import { AlertCircle, Loader2, RefreshCcw } from 'lucide-react';
import { useAsync } from '../../../../hooks/useAsync';
import { useLocale, useTranslations } from '../../../../i18n';
import { cvTemplatePresetService } from '../../../../services/cvTemplatePreset.service';
import { getCvTemplateUiMessages } from '../../../_components/cv-templates/cvTemplateMessages';
import { useCanvasStore } from '../store/useCanvasStore';
import { ElementView } from './ElementView';
import { CANVAS_PAGE_WIDTH, CANVAS_PAGE_HEIGHT } from '../canvas.types';
import { TemplateReplaceDialog } from './TemplateReplaceDialog';
import {
  resolveBuilderTemplatesPanelState,
  type BuilderTemplate,
} from './templatesPanelState';

const THUMB_WIDTH = 232;
const SCALE = THUMB_WIDTH / CANVAS_PAGE_WIDTH;

const TemplateThumb = ({ template }: { template: BuilderTemplate }) => {
  // Build 1 lần để preview (id cố định trong vòng đời card).
  const pages = useMemo(() => template.build(), [template]);
  const page = pages[0];

  return (
    <div
      style={{
        width: THUMB_WIDTH,
        height: CANVAS_PAGE_HEIGHT * SCALE,
        overflow: 'hidden',
        position: 'relative',
        borderRadius: 6,
        border: '1px solid #e5e7eb',
        background: page.background,
      }}
    >
      <div
        style={{
          width: CANVAS_PAGE_WIDTH,
          height: CANVAS_PAGE_HEIGHT,
          transform: `scale(${SCALE})`,
          transformOrigin: 'top left',
          position: 'absolute',
          top: 0,
          left: 0,
          pointerEvents: 'none',
        }}
      >
        {[...page.elements]
          .sort((a, b) => a.zIndex - b.zIndex)
          .map((el) => (
            <ElementView
              key={el.id}
              element={el}
              selected={false}
              editing={false}
              onStartEdit={() => {}}
              onStopEdit={() => {}}
            />
          ))}
      </div>
    </div>
  );
};

export const TemplatesPanel = () => {
  const { locale } = useLocale();
  const { pages } = useTranslations();
  const uiMessages = getCvTemplateUiMessages(locale);
  const applyTemplate = useCanvasStore((s) => s.applyTemplate);
  const document = useCanvasStore((s) => s.document);
  const [reloadNonce, setReloadNonce] = useState(0);
  const presetsState = useAsync(
    () => cvTemplatePresetService.list({ includeCanvas: true }),
    [reloadNonce],
  );
  const [pendingTemplate, setPendingTemplate] = useState<BuilderTemplate | null>(null);

  const hasContent = document.pages.some((p) => p.elements.length > 0);
  const panelState = useMemo(
    () =>
      resolveBuilderTemplatesPanelState({
        loading: presetsState.loading,
        error: presetsState.error,
        data: presetsState.data,
        locale,
      }),
    [locale, presetsState.data, presetsState.error, presetsState.loading],
  );

  const applySelectedTemplate = (template: BuilderTemplate) => {
    applyTemplate(template.build(), template.name);
  };

  const handleApply = (template: BuilderTemplate) => {
    if (hasContent) {
      setPendingTemplate(template);
      return;
    }

    applySelectedTemplate(template);
  };

  const handleConfirmApply = () => {
    if (!pendingTemplate) {
      return;
    }

    applySelectedTemplate(pendingTemplate);
    setPendingTemplate(null);
  };

  return (
    <div>
      <h2 className="text-sm font-bold text-[#111827]">{uiMessages.builder.panelTitle}</h2>
      <p className="mb-3 mt-1 text-xs text-[#6b7280]">
        {uiMessages.builder.panelDescription}
      </p>

      {panelState.status === 'loading' ? (
        <div
          aria-busy="true"
          className="flex items-center gap-2 rounded-md border border-[#e5e7eb] bg-white p-3 text-xs text-[#4b5563]"
          role="status"
        >
          <Loader2 aria-hidden="true" className="h-4 w-4 shrink-0 animate-spin text-[#2563eb]" />
          <span>{uiMessages.builder.loadingTemplates}</span>
        </div>
      ) : panelState.status === 'error' ? (
        <div
          className="flex flex-col gap-2.5 rounded-md border border-[#fecaca] bg-white p-3 text-[#111827]"
          role="alert"
        >
          <div className="flex items-start gap-2">
            <AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-[#dc2626]" />
            <div>
              <p className="text-xs font-semibold text-[#111827]">
                {uiMessages.builder.loadTemplatesErrorTitle}
              </p>
              <p className="mt-0.5 text-xs text-[#4b5563]">
                {uiMessages.builder.loadTemplatesErrorDescription}
              </p>
            </div>
          </div>
          <button
            className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-md bg-[#111827] px-3 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90"
            onClick={() => setReloadNonce((current) => current + 1)}
            type="button"
          >
            <RefreshCcw aria-hidden="true" className="h-3.5 w-3.5" />
            <span>{uiMessages.builder.retry}</span>
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {panelState.templates.map((template) => (
            <div key={template.id} className="flex flex-col gap-2">
              <TemplateThumb template={template} />
              <div>
                <p className="text-sm font-semibold text-[#111827]">
                  {template.name}
                </p>
                <p className="text-xs text-[#6b7280]">{template.description}</p>
              </div>
              <button
                type="button"
                onClick={() => handleApply(template)}
                className="rounded-md px-3 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90"
                style={{ background: template.accent }}
              >
                {pages.cvTemplates.card.useTemplate}
              </button>
            </div>
          ))}
        </div>
      )}

      <TemplateReplaceDialog
        isOpen={Boolean(pendingTemplate)}
        onCancel={() => setPendingTemplate(null)}
        onConfirm={handleConfirmApply}
        templateName={pendingTemplate?.name ?? ''}
        translations={pages.cvTemplates.templateReplaceDialog}
      />
    </div>
  );
};
