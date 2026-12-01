import { useState } from "react";

import {
  CANVAS_PAGE_HEIGHT,
  CANVAS_PAGE_WIDTH,
  type CanvasDocument,
} from "../../CvBuilderPage/canvas/canvas.types";
import { CvTemplatePreview } from "../../_components/cv-templates/CvTemplatePreview";

const DEFAULT_AI_PREVIEW_WIDTH = 270;

export function CanvasPreview({
  canvas,
  className = "",
  fallbackWidth = DEFAULT_AI_PREVIEW_WIDTH,
  hidePager = false,
  onPageIndexChange,
  pageIndex: controlledPageIndex,
  pageLabel,
}: {
  canvas: CanvasDocument;
  className?: string;
  fallbackWidth?: number;
  hidePager?: boolean;
  onPageIndexChange?: (nextPageIndex: number) => void;
  pageIndex?: number;
  pageLabel: (current: number, total: number) => string;
}) {
  const [internalPageIndex, setInternalPageIndex] = useState(0);
  const activeIndex =
    controlledPageIndex !== undefined ? controlledPageIndex : internalPageIndex;
  const safeIndex =
    canvas.pages.length > 0
      ? Math.min(Math.max(0, activeIndex), canvas.pages.length - 1)
      : 0;
  const page = canvas.pages[safeIndex];

  if (!page) {
    return null;
  }

  const pageWidth = canvas.pageSize?.width || CANVAS_PAGE_WIDTH;
  const pageHeight = canvas.pageSize?.height || CANVAS_PAGE_HEIGHT;

  const setPageIndex = (next: number) => {
    if (onPageIndexChange) {
      onPageIndexChange(next);
      return;
    }
    setInternalPageIndex(next);
  };

  return (
    <div className={`admin-cv-template-ai__preview ${className}`.trim()}>
      <div
        className="admin-cv-template-ai__preview-frame"
        style={{
          aspectRatio: `${pageWidth} / ${pageHeight}`,
          width: "100%",
        }}
      >
        <CvTemplatePreview
          canvas={canvas}
          fallbackWidth={fallbackWidth}
          pageIndex={safeIndex}
        />
      </div>

      {!hidePager && canvas.pages.length > 1 ? (
        <div className="admin-cv-template-ai__preview-pager">
          <button
            disabled={safeIndex === 0}
            onClick={() => setPageIndex(safeIndex - 1)}
            type="button"
          >
            ‹
          </button>
          <span>{pageLabel(safeIndex + 1, canvas.pages.length)}</span>
          <button
            disabled={safeIndex >= canvas.pages.length - 1}
            onClick={() => setPageIndex(safeIndex + 1)}
            type="button"
          >
            ›
          </button>
        </div>
      ) : null}
    </div>
  );
}
