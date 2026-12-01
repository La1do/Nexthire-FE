import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';

import { getIcon } from '../../CvBuilderPage/canvas/icons';
import {
  CANVAS_PAGE_HEIGHT,
  CANVAS_PAGE_WIDTH,
  type CanvasDocument,
  type CanvasElement,
} from '../../CvBuilderPage/canvas/canvas.types';

const DEFAULT_PREVIEW_WIDTH = 276;

function PreviewCanvasElement({ element }: { element: CanvasElement }) {
  if (element.hidden) {
    return null;
  }

  if (element.type === 'shape' && element.shape === 'line') {
    const strokeWidth = Math.max(1, element.strokeWidth || 2);
    const height = Math.max(element.height, strokeWidth);
    return (
      <svg
        aria-hidden="true"
        height={height}
        style={{
          left: element.x,
          opacity: element.opacity,
          overflow: 'visible',
          position: 'absolute',
          top: element.y,
          transform: element.rotation ? `rotate(${element.rotation}deg)` : undefined,
          transformOrigin: 'center center',
          zIndex: element.zIndex,
        }}
        width={element.width}
      >
        <line
          stroke={element.stroke}
          strokeLinecap="round"
          strokeWidth={strokeWidth}
          x1={0}
          x2={element.width}
          y1={height / 2}
          y2={height / 2}
        />
      </svg>
    );
  }

  const box: CSSProperties = {
    height: element.height,
    left: element.x,
    opacity: element.opacity,
    position: 'absolute',
    top: element.y,
    transform: element.rotation ? `rotate(${element.rotation}deg)` : undefined,
    transformOrigin: 'center center',
    width: element.width,
    zIndex: element.zIndex,
  };

  if (element.type === 'shape') {
    return (
      <div
        style={{
          ...box,
          background: element.fill,
          border:
            element.strokeWidth > 0
              ? `${element.strokeWidth}px solid ${element.stroke}`
              : undefined,
          borderRadius:
            element.shape === 'ellipse' ? '50%' : element.borderRadius,
          boxSizing: 'border-box',
          overflow: 'hidden',
        }}
      >
        {element.imageSrc ? (
          <img
            alt=""
            src={element.imageSrc}
            style={{
              display: 'block',
              height: '100%',
              objectFit: element.imageFit ?? 'cover',
              objectPosition: `${element.imagePositionX ?? 50}% ${element.imagePositionY ?? 50}%`,
              width: '100%',
            }}
          />
        ) : null}
      </div>
    );
  }

  if (element.type === 'icon') {
    const Icon = getIcon(element.name);
    return (
      <div style={{ ...box, color: element.color }}>
        <Icon height="100%" strokeWidth={2} width="100%" />
      </div>
    );
  }

  if (element.type === 'image') {
    return (
      <img
        alt=""
        src={element.src}
        style={{
          ...box,
          borderRadius: element.borderRadius,
          display: 'block',
          objectFit: element.objectFit,
          objectPosition: `${element.objectPositionX ?? 50}% ${element.objectPositionY ?? 50}%`,
        }}
      />
    );
  }

  return (
    <div
      style={{
        ...box,
        color: element.color,
        fontFamily: element.fontFamily,
        fontSize: element.fontSize,
        fontStyle: element.italic ? 'italic' : undefined,
        fontWeight: element.fontWeight,
        letterSpacing: `${element.letterSpacing}px`,
        lineHeight: element.lineHeight,
        overflow: 'hidden',
        textAlign: element.align,
        textDecoration: element.underline ? 'underline' : undefined,
        whiteSpace: 'pre-wrap',
        wordBreak: 'break-word',
      }}
    >
      {element.text}
    </div>
  );
}

export function CvTemplatePreview({
  canvas,
  className = '',
  fallbackWidth = DEFAULT_PREVIEW_WIDTH,
  pageIndex = 0,
}: {
  canvas: CanvasDocument;
  className?: string;
  fallbackWidth?: number;
  pageIndex?: number;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [measuredWidth, setMeasuredWidth] = useState(fallbackWidth);

  useEffect(() => {
    const node = containerRef.current;
    if (!node) {
      return;
    }

    const updateWidth = () => {
      const nextWidth = node.getBoundingClientRect().width;
      if (nextWidth > 0) {
        setMeasuredWidth(nextWidth);
      }
    };

    updateWidth();

    if (typeof ResizeObserver === 'undefined') {
      return;
    }

    const observer = new ResizeObserver(updateWidth);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const safePageIndex =
    canvas.pages.length > 0
      ? Math.min(Math.max(0, pageIndex), canvas.pages.length - 1)
      : 0;
  const page = canvas.pages[safePageIndex];
  const pageWidth = canvas.pageSize?.width || CANVAS_PAGE_WIDTH;
  const pageHeight = canvas.pageSize?.height || CANVAS_PAGE_HEIGHT;
  const scale = measuredWidth / pageWidth;

  const sortedElements = useMemo(
    () =>
      page
        ? [...page.elements].sort((a, b) => a.zIndex - b.zIndex)
        : [],
    [page],
  );

  if (!page) {
    return null;
  }

  return (
    <div
      aria-hidden="true"
      className={className}
      ref={containerRef}
      style={{
        height: '100%',
        overflow: 'hidden',
        position: 'relative',
        width: '100%',
      }}
    >
      <div
        style={{
          background: page.background || '#ffffff',
          height: pageHeight,
          left: 0,
          pointerEvents: 'none',
          position: 'absolute',
          top: 0,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
          width: pageWidth,
        }}
      >
        {sortedElements.map((element) => (
          <PreviewCanvasElement element={element} key={element.id} />
        ))}
      </div>
    </div>
  );
}
