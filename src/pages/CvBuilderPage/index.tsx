import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  Copy,
  Loader2,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  RefreshCcw,
  Trash2,
} from 'lucide-react';
import { CanvasHeader } from './canvas/components/CanvasHeader';
import { InsertPanel } from './canvas/components/InsertPanel';
import { TemplatesPanel } from './canvas/components/TemplatesPanel';
import { TemplateReplaceDialog } from './canvas/components/TemplateReplaceDialog';
import { MyCvsPanel } from './canvas/components/MyCvsPanel';
import { ColorField } from './canvas/components/ColorField';
import { CanvasStage } from './canvas/components/CanvasStage';
import { PropertiesPanel } from './canvas/components/PropertiesPanel';
import { LayersPanel } from './canvas/components/LayersPanel';
import { useCanvasStore } from './canvas/store/useCanvasStore';
import { useCanvasKeyboard } from './canvas/hooks/useCanvasKeyboard';
import type { CanvasDocument } from './canvas/canvas.types';
import {
  resolveRoutePresetLoadOutcome,
  resolveTemplateSelectionResult,
  type PresetSelectionResolution,
} from './presetLoad';
import { cvTemplatePresetService } from '../../services/cvTemplatePreset.service';
import { useLocale, useTranslations } from '../../i18n';
import { getCvTemplateUiMessages } from '../_components/cv-templates/cvTemplateMessages';

type RightTab = 'properties' | 'layers';
type LeftTab = 'insert' | 'templates' | 'mine';
type MobilePanel = 'left' | 'right' | null;

const PageControls = () => {
  const doc = useCanvasStore((s) => s.document);
  const activePageId = useCanvasStore((s) => s.activePageId);
  const duplicatePage = useCanvasStore((s) => s.duplicatePage);
  const removePage = useCanvasStore((s) => s.removePage);
  const setPageBackground = useCanvasStore((s) => s.setPageBackground);

  const page = doc.pages.find((p) => p.id === activePageId);
  const idx = doc.pages.findIndex((p) => p.id === activePageId);

  return (
    <div className="shrink-0 border-t border-[#e5e7eb] p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-[#9ca3af]">
          Trang {idx + 1}/{doc.pages.length}
        </span>
        <div className="flex gap-1">
          <button
            type="button"
            title="Nhân bản trang"
            aria-label="Nhân bản trang"
            onClick={() => duplicatePage(activePageId)}
            className="flex h-7 w-7 items-center justify-center rounded-md border border-[#e5e7eb] bg-white text-[#6b7280] transition-colors hover:border-[#f23b94] hover:bg-[#fef3f8] hover:text-[#f23b94]"
          >
            <Copy size={14} />
          </button>
          <button
            type="button"
            title="Xóa trang"
            aria-label="Xóa trang"
            disabled={doc.pages.length <= 1}
            onClick={() => removePage(activePageId)}
            className="flex h-7 w-7 items-center justify-center rounded-md border border-[#fecaca] bg-white text-[#dc2626] transition-colors hover:bg-[#fef2f2] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Trash2 size={14} />
          </button>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <span className="shrink-0 text-[11px] text-[#6b7280]">Nền</span>
        <ColorField
          value={page?.background ?? '#ffffff'}
          onChange={(v) => setPageBackground(activePageId, v)}
          allowTransparent={false}
        />
      </div>
    </div>
  );
};

const CollapsedRail = ({
  onOpen,
  side,
  title,
  label,
}: {
  onOpen: () => void;
  side: 'left' | 'right';
  title: string;
  label: string;
}) => {
  const Icon = side === 'left' ? PanelLeftOpen : PanelRightOpen;
  return (
    <button
      type="button"
      onClick={onOpen}
      title={title}
      aria-label={title}
      className={`group hidden w-11 shrink-0 cursor-pointer flex-col items-center gap-3 bg-[#f7f6fb] pt-3 transition-colors hover:bg-[#efeef6] md:flex ${
        side === 'left'
          ? 'border-r border-[#d9d9e3]'
          : 'border-l border-[#d9d9e3]'
      }`}
    >
      <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#d9d9e3] bg-white text-[#6b7280] shadow-sm transition-colors group-hover:border-[#f23b94] group-hover:bg-[#fef3f8] group-hover:text-[#f23b94]">
        <Icon size={18} />
      </span>
      <span className="select-none text-[11px] font-semibold tracking-wide text-[#9ca3af] [writing-mode:vertical-rl] group-hover:text-[#6b7280]">
        {label}
      </span>
    </button>
  );
};

const MIN_W = 220;
const MAX_W = 460;
const DEFAULT_RIGHT_W = 268;

type PresetLoadStatus =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'loaded' }
  | { status: 'error'; errorKind: 'not-found' | 'load-failed' };

// Thanh kéo để đổi bề rộng sidebar.
const ResizeHandle = ({
  side,
  width,
  setWidth,
}: {
  side: 'left' | 'right';
  width: number;
  setWidth: (w: number) => void;
}) => {
  const onMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = width;
    const onMove = (ev: MouseEvent) => {
      const dx = ev.clientX - startX;
      const next = side === 'left' ? startW + dx : startW - dx;
      setWidth(Math.max(MIN_W, Math.min(MAX_W, next)));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  };

  return (
    <div
      onMouseDown={onMouseDown}
      title="Kéo để đổi bề rộng"
      className="hidden w-1.5 shrink-0 cursor-col-resize bg-transparent transition-colors hover:bg-[#f23b94]/40 md:block"
    />
  );
};

const MobileDrawer = ({
  open,
  side,
  title,
  onClose,
  children,
}: {
  open: boolean;
  side: 'left' | 'right';
  title: string;
  onClose: () => void;
  children: ReactNode;
}) => {
  if (!open) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-40 md:hidden">
      <button
        type="button"
        aria-label="Đóng bảng"
        className="absolute inset-0 bg-black/40"
        onClick={onClose}
      />
      <aside
        className={`absolute top-0 flex h-full w-[min(88vw,360px)] flex-col bg-[#f7f6fb] shadow-2xl ${
          side === 'left' ? 'left-0' : 'right-0'
        }`}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-[#d9d9e3] bg-white px-4 py-3">
          <p className="text-sm font-bold text-[#111827]">{title}</p>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-md border border-[#e5e7eb] text-[#6b7280]"
            aria-label="Đóng bảng"
          >
            ×
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
      </aside>
    </div>
  );
};

export function CvBuilderPage() {
  useCanvasKeyboard();
  const navigate = useNavigate();
  const { locale } = useLocale();
  const { pages } = useTranslations();
  const uiMessages = getCvTemplateUiMessages(locale);
  const { templateId } = useParams<{ templateId?: string }>();
  const loadDocument = useCanvasStore((s) => s.loadDocument);
  const localeRef = useRef(locale);
  localeRef.current = locale;
  const [rightTab, setRightTab] = useState<RightTab>('properties');
  const [leftTab, setLeftTab] = useState<LeftTab>('insert');
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [leftW, setLeftW] = useState(280);
  const [rightW, setRightW] = useState(DEFAULT_RIGHT_W);
  const [mobilePanel, setMobilePanel] = useState<MobilePanel>(null);
  const [presetLoadState, setPresetLoadState] = useState<PresetLoadStatus>(() =>
    templateId ? { status: 'loading' } : { status: 'idle' },
  );
  const [presetReloadNonce, setPresetReloadNonce] = useState(0);
  const [pendingRoutePreset, setPendingRoutePreset] = useState<{
    document: CanvasDocument;
    templateName: string;
  } | null>(null);

  // Trang CV builder tự quản scroll nội bộ (canvas + 2 sidebar),
  // khóa scroll toàn trang để không bị cuộn ngoài ý muốn.
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
    };
  }, []);

  useEffect(() => {
    setPendingRoutePreset(null);

    if (!templateId) {
      setPresetLoadState({ status: 'idle' });
      return;
    }

    let active = true;
    setPresetLoadState({ status: 'loading' });

    const applyResolution = (resolution: PresetSelectionResolution) => {
      const outcome = resolveRoutePresetLoadOutcome({
        resolution,
        currentDocument: useCanvasStore.getState().document,
      });

      if (outcome.action === 'loaded') {
        loadDocument(outcome.document, null);
        setPresetLoadState({ status: 'loaded' });
        return;
      }

      if (outcome.action === 'confirm-replace') {
        setPendingRoutePreset({
          document: outcome.document,
          templateName: outcome.templateName,
        });
        setPresetLoadState({ status: 'idle' });
        return;
      }

      setPresetLoadState({
        status: 'error',
        errorKind: outcome.errorKind,
      });
    };

    cvTemplatePresetService
      .get(templateId)
      .then((preset) => {
        if (!active) return;
        applyResolution(
          resolveTemplateSelectionResult({
            templateId,
            preset,
            locale: localeRef.current,
          }),
        );
      })
      .catch((error: unknown) => {
        if (!active) return;
        applyResolution(
          resolveTemplateSelectionResult({
            templateId,
            error,
            locale: localeRef.current,
          }),
        );
      });

    return () => {
      active = false;
    };
  }, [loadDocument, presetReloadNonce, templateId]);

  const handleCancelPendingPreset = useCallback(() => {
    setPendingRoutePreset(null);
    setPresetLoadState({ status: 'idle' });
    if (templateId) {
      navigate('/cv-builder', { replace: true });
    }
  }, [navigate, templateId]);

  const handleConfirmPendingPreset = useCallback(() => {
    if (!pendingRoutePreset) {
      return;
    }

    loadDocument(pendingRoutePreset.document, null);
    setPendingRoutePreset(null);
    setPresetLoadState({ status: 'loaded' });
  }, [loadDocument, pendingRoutePreset]);

  const tabBtn = (active: boolean) =>
    `flex-1 whitespace-nowrap border-b-2 px-2 py-2 text-[13px] font-medium ${
      active
        ? 'border-[#f23b94] text-[#f23b94]'
        : 'border-transparent text-[#6b7280] hover:text-[#111827]'
    }`;

  const collapseBtn =
    'mx-1 flex h-8 w-8 shrink-0 items-center justify-center self-center rounded-md border border-[#e5e7eb] bg-white text-[#6b7280] transition-colors hover:border-[#f23b94] hover:bg-[#fef3f8] hover:text-[#f23b94]';

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-[#f7f6fb]">
      <CanvasHeader />

      <div className="border-b border-[#d9d9e3] bg-white px-4 py-2 md:hidden">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setMobilePanel('left')}
            className="rounded-md border border-[#e5e7eb] bg-white px-3 py-2 text-sm font-medium text-[#111827]"
          >
            Công cụ
          </button>
          <button
            type="button"
            onClick={() => setMobilePanel('right')}
            className="rounded-md border border-[#e5e7eb] bg-white px-3 py-2 text-sm font-medium text-[#111827]"
          >
            Thuộc tính
          </button>
        </div>
      </div>

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Left: chèn nội dung / mẫu */}
        {leftOpen ? (
          <aside
            style={{ width: leftW }}
            className="hidden h-full shrink-0 flex-col overflow-hidden border-r border-[#d9d9e3] bg-[#f7f6fb] md:flex"
          >
            <div className="flex shrink-0 border-b border-[#d9d9e3]">
              <button
                type="button"
                className={tabBtn(leftTab === 'insert')}
                onClick={() => setLeftTab('insert')}
              >
                Chèn
              </button>
              <button
                type="button"
                className={tabBtn(leftTab === 'templates')}
                onClick={() => setLeftTab('templates')}
              >
                Mẫu
              </button>
              <button
                type="button"
                className={tabBtn(leftTab === 'mine')}
                onClick={() => setLeftTab('mine')}
              >
                Đã lưu
              </button>
              <button
                type="button"
                onClick={() => setLeftOpen(false)}
                title="Thu gọn bảng bên trái"
                aria-label="Thu gọn bảng bên trái"
                className={collapseBtn}
              >
                <PanelLeftClose size={16} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4">
              {leftTab === 'insert' && <InsertPanel />}
              {leftTab === 'templates' && <TemplatesPanel />}
              {leftTab === 'mine' && <MyCvsPanel />}
            </div>
          </aside>
        ) : (
          <CollapsedRail
            side="left"
            onOpen={() => setLeftOpen(true)}
            title="Mở bảng công cụ"
            label="CÔNG CỤ"
          />
        )}

        {leftOpen && (
          <ResizeHandle side="left" width={leftW} setWidth={setLeftW} />
        )}

        {/* Center: canvas */}
        <main className="relative flex min-w-0 flex-1 overflow-hidden">
          {presetLoadState.status === 'loading' ? (
            <div
              aria-live="polite"
              className="absolute inset-x-4 top-4 z-20 mx-auto flex max-w-md items-center gap-2.5 rounded-lg border border-[#d9d9e3] bg-white px-4 py-2.5 text-sm font-medium text-[#111827] shadow-md"
              role="status"
            >
              <Loader2 aria-hidden="true" className="h-4 w-4 shrink-0 animate-spin text-[#2563eb]" />
              <span>{uiMessages.builder.presetLoading}</span>
            </div>
          ) : null}

          {presetLoadState.status === 'error' ? (
            <div
              className="absolute inset-x-4 top-4 z-20 mx-auto flex max-w-lg flex-col gap-3 rounded-lg border border-[#fecaca] bg-white p-4 text-[#111827] shadow-lg"
              role="alert"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-[#dc2626]" />
                <div className="min-w-0 flex-1">
                  <h2 className="text-sm font-semibold text-[#111827]">
                    {presetLoadState.errorKind === 'not-found'
                      ? uiMessages.builder.presetNotFoundTitle
                      : uiMessages.builder.presetErrorTitle}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[#4b5563]">
                    {presetLoadState.errorKind === 'not-found'
                      ? uiMessages.builder.presetNotFoundDescription
                      : uiMessages.builder.presetErrorDescription}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {presetLoadState.errorKind === 'load-failed' ? (
                  <button
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md bg-[#111827] px-3 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90"
                    onClick={() => setPresetReloadNonce((current) => current + 1)}
                    type="button"
                  >
                    <RefreshCcw aria-hidden="true" className="h-3.5 w-3.5" />
                    <span>{uiMessages.builder.retry}</span>
                  </button>
                ) : null}
                <Link
                  className="inline-flex min-h-[36px] items-center rounded-md border border-[#d9d9e3] bg-white px-3 py-1.5 text-xs font-semibold text-[#111827] hover:bg-[#f7f6fb]"
                  to="/cv-templates"
                >
                  {uiMessages.builder.backToTemplates}
                </Link>
                <button
                  className="ml-auto inline-flex min-h-[36px] items-center rounded-md px-2.5 py-1.5 text-xs font-medium text-[#6b7280] hover:bg-[#f7f6fb] hover:text-[#111827]"
                  onClick={() => setPresetLoadState({ status: 'idle' })}
                  type="button"
                >
                  {uiMessages.builder.dismiss}
                </button>
              </div>
            </div>
          ) : null}

          <CanvasStage />
        </main>

        {rightOpen && (
          <ResizeHandle side="right" width={rightW} setWidth={setRightW} />
        )}

        {/* Right: thuộc tính / layers */}
        {rightOpen ? (
          <aside
            style={{ width: rightW }}
            className="hidden h-full shrink-0 flex-col overflow-hidden border-l border-[#d9d9e3] bg-white md:flex"
          >
            <div className="flex shrink-0 border-b border-[#e5e7eb]">
              <button
                type="button"
                onClick={() => setRightOpen(false)}
                title="Thu gọn bảng bên phải"
                aria-label="Thu gọn bảng bên phải"
                className={collapseBtn}
              >
                <PanelRightClose size={16} />
              </button>
              <button
                type="button"
                className={tabBtn(rightTab === 'properties')}
                onClick={() => setRightTab('properties')}
              >
                Thuộc tính
              </button>
              <button
                type="button"
                className={tabBtn(rightTab === 'layers')}
                onClick={() => setRightTab('layers')}
              >
                Lớp
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              {rightTab === 'properties' ? <PropertiesPanel /> : <LayersPanel />}
            </div>
            <PageControls />
          </aside>
        ) : (
          <CollapsedRail
            side="right"
            onOpen={() => setRightOpen(true)}
            title="Mở bảng thuộc tính"
            label="THUỘC TÍNH"
          />
        )}
      </div>

      <MobileDrawer
        open={mobilePanel === 'left'}
        side="left"
        title="Công cụ"
        onClose={() => setMobilePanel(null)}
      >
        <div className="flex shrink-0 border-b border-[#d9d9e3]">
          <button
            type="button"
            className={tabBtn(leftTab === 'insert')}
            onClick={() => setLeftTab('insert')}
          >
            Chèn
          </button>
          <button
            type="button"
            className={tabBtn(leftTab === 'templates')}
            onClick={() => setLeftTab('templates')}
          >
            Mẫu
          </button>
          <button
            type="button"
            className={tabBtn(leftTab === 'mine')}
            onClick={() => setLeftTab('mine')}
          >
            Đã lưu
          </button>
        </div>
        <div className="pt-4">
          {leftTab === 'insert' && <InsertPanel />}
          {leftTab === 'templates' && <TemplatesPanel />}
          {leftTab === 'mine' && <MyCvsPanel />}
        </div>
      </MobileDrawer>

      <MobileDrawer
        open={mobilePanel === 'right'}
        side="right"
        title="Thuộc tính"
        onClose={() => setMobilePanel(null)}
      >
        <div className="flex shrink-0 border-b border-[#e5e7eb]">
          <button
            type="button"
            className={tabBtn(rightTab === 'properties')}
            onClick={() => setRightTab('properties')}
          >
            Thuộc tính
          </button>
          <button
            type="button"
            className={tabBtn(rightTab === 'layers')}
            onClick={() => setRightTab('layers')}
          >
            Lớp
          </button>
        </div>
        <div className="pt-4">
          {rightTab === 'properties' ? <PropertiesPanel /> : <LayersPanel />}
          <PageControls />
        </div>
      </MobileDrawer>

      <TemplateReplaceDialog
        isOpen={Boolean(pendingRoutePreset)}
        onCancel={handleCancelPendingPreset}
        onConfirm={handleConfirmPendingPreset}
        templateName={pendingRoutePreset?.templateName ?? ''}
        translations={pages.cvTemplates.templateReplaceDialog}
      />
    </div>
  );
}

export default CvBuilderPage;
