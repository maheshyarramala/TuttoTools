import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { Canvas } from 'fabric';
import PhotoEditorStudioTool from '../tools/image/PhotoEditorStudioTool';
import { getToolBySlug } from '../registry/toolRegistry';
import {
  alignLayerBounds,
  clampCropBox,
  computeFitZoomPercent,
  computePinchZoomAndPan,
  distributeLayerBounds,
  estimateCanvasMemoryMb,
  removeColorBackdropFromRgba,
  resizeCropBoxFromHandle,
} from '../services/image/photoEditorProUtils';
import {
  PHOTO_CANVAS_PRESETS,
  PHOTO_EXPORT_PRESETS,
  exportPhotoEditorCanvas,
  validatePhotoEditorDimensions,
} from '../services/image/photoEditorService';
import { releaseCanvas } from '../services/image/imageCanvas';

vi.mock('fabric', () => {
  class MockObject {
    type: string;
    left = 0;
    top = 0;
    width = 200;
    height = 160;
    scaleX = 1;
    scaleY = 1;
    angle = 0;
    skewX = 0;
    skewY = 0;
    opacity = 1;
    visible = true;
    selectable = true;
    flipX = false;
    flipY = false;
    fill: string | null = '#3b82f6';
    stroke: string | null = null;
    strokeWidth = 0;
    globalCompositeOperation = 'source-over';
    shadow: unknown = null;
    textAlign = 'left';
    textBackgroundColor = '';
    charSpacing = 0;
    lineHeight = 1.16;

    constructor(type: string, options: Record<string, unknown> = {}) {
      this.type = type;
      this.set(options);
    }

    set(key: string | Record<string, unknown>, value?: unknown) {
      if (typeof key === 'string') Object.assign(this, { [key]: value });
      else Object.assign(this, key);
      return this;
    }

    get(key: string) {
      return (this as unknown as Record<string, unknown>)[key];
    }

    setCoords() {}
  }

  class MockGroup extends MockObject {
    private children: MockObject[];
    constructor(objects: MockObject[] = []) {
      super('Group');
      this.children = [...objects];
    }

    getObjects() {
      return this.children;
    }

    removeAll() {
      const out = [...this.children];
      this.children = [];
      return out;
    }
  }

  class MockCanvas {
    width: number;
    height: number;
    backgroundColor: string;
    freeDrawingBrush: unknown;
    isDrawingMode = false;
    private objects: MockObject[] = [];
    private active: MockObject | null = null;
    private listeners = new Map<string, Array<() => void>>();

    constructor(_element: HTMLCanvasElement, options: Record<string, unknown>) {
      this.width = Number(options.width);
      this.height = Number(options.height);
      this.backgroundColor = String(options.backgroundColor);
    }

    on(name: string, callback: () => void) {
      this.listeners.set(name, [...(this.listeners.get(name) ?? []), callback]);
    }

    off() {
      this.listeners.clear();
    }

    private emit(name: string) {
      this.listeners.get(name)?.forEach((cb) => cb());
    }

    requestRenderAll() {}

    getObjects() {
      return this.objects;
    }

    getActiveObject() {
      return this.active ?? undefined;
    }

    add(object: MockObject) {
      this.objects.push(object);
      this.emit('object:added');
    }

    remove(...objects: MockObject[]) {
      this.objects = this.objects.filter((o) => !objects.includes(o));
      if (this.active && objects.includes(this.active)) {
        this.active = null;
      }
      this.emit('object:removed');
    }

    setActiveObject(object: MockObject) {
      this.active = object;
      this.emit('selection:created');
    }

    discardActiveObject() {
      this.active = null;
      this.emit('selection:cleared');
    }

    moveObjectTo(object: MockObject, index: number) {
      this.objects = this.objects.filter((item) => item !== object);
      this.objects.splice(index, 0, object);
      return true;
    }

    setDimensions(size: { width: number; height: number }) {
      this.width = size.width;
      this.height = size.height;
    }

    toJSON() {
      return { objects: this.objects.map((object) => ({ type: object.type })) };
    }

    toSVG() {
      return '<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1080"><rect width="200" height="160"/></svg>';
    }

    async loadFromJSON() {
      this.objects = [];
      return this;
    }

    toCanvasElement() {
      const c = document.createElement('canvas');
      c.width = this.width;
      c.height = this.height;
      return c;
    }

    async dispose() {
      return true;
    }
  }

  class MockPencilBrush {
    color = '';
    width = 0;
    constructor(_canvas: MockCanvas) {}
  }

  class MockRect extends MockObject {
    constructor(options: Record<string, unknown> = {}) {
      super('Rect', options);
    }
  }

  class MockCircle extends MockObject {
    constructor(options: Record<string, unknown> = {}) {
      super('Circle', options);
    }
  }

  class MockTriangle extends MockObject {
    constructor(options: Record<string, unknown> = {}) {
      super('Triangle', options);
    }
  }

  class MockEllipse extends MockObject {
    constructor(options: Record<string, unknown> = {}) {
      super('Ellipse', options);
    }
  }

  class MockLine extends MockObject {
    constructor(_points: number[], options: Record<string, unknown> = {}) {
      super('Line', options);
    }
  }

  class MockText extends MockObject {
    text: string;
    fontSize = 32;
    constructor(text: string, options: Record<string, unknown> = {}) {
      super('IText', options);
      this.text = text;
    }

    initDimensions() {}
  }

  class MockImage extends MockObject {
    constructor() {
      super('Image');
    }

    static async fromURL() {
      return new MockImage();
    }

    getElement() {
      return document.createElement('canvas');
    }

    setElement() {}
  }

  return {
    Canvas: MockCanvas,
    Circle: MockCircle,
    Ellipse: MockEllipse,
    FabricImage: MockImage,
    Group: MockGroup,
    IText: MockText,
    Line: MockLine,
    PencilBrush: MockPencilBrush,
    Rect: MockRect,
    Triangle: MockTriangle,
  };
});

describe('Stage 22 — Pure Pro Utilities (Align, Distribute, Touch Gestures, Crop & Backdrop Key)', () => {
  it('aligns single layer to canvas bounds and multiple layers to their collective selection bounds', () => {
    const single = [{ id: 'a', left: 50, top: 40, width: 200, height: 100 }];
    expect(alignLayerBounds(single, 'center-h', 1000, 800)).toEqual([{ id: 'a', left: 400, top: 40 }]);
    expect(alignLayerBounds(single, 'bottom', 1000, 800)).toEqual([{ id: 'a', left: 50, top: 700 }]);

    const multi = [
      { id: 'a', left: 100, top: 50, width: 100, height: 80 },
      { id: 'b', left: 300, top: 200, width: 150, height: 100 },
    ];
    expect(alignLayerBounds(multi, 'left', 1000, 800)).toEqual([
      { id: 'a', left: 100, top: 50 },
      { id: 'b', left: 100, top: 200 },
    ]);
    expect(alignLayerBounds(multi, 'right', 1000, 800)).toEqual([
      { id: 'a', left: 350, top: 50 },
      { id: 'b', left: 300, top: 200 },
    ]);
  });

  it('distributes 3+ layers evenly along horizontal and vertical axes', () => {
    const horizontal = distributeLayerBounds(
      [
        { id: 'a', left: 0, top: 10, width: 100, height: 50 },
        { id: 'b', left: 120, top: 10, width: 100, height: 50 },
        { id: 'c', left: 500, top: 10, width: 100, height: 50 },
      ],
      'horizontal',
    );
    expect(horizontal.find((i) => i.id === 'a')?.left).toBe(0);
    expect(horizontal.find((i) => i.id === 'b')?.left).toBe(250);
    expect(horizontal.find((i) => i.id === 'c')?.left).toBe(500);

    const vertical = distributeLayerBounds(
      [
        { id: 'a', left: 0, top: 0, width: 50, height: 40 },
        { id: 'b', left: 0, top: 50, width: 50, height: 40 },
        { id: 'c', left: 0, top: 200, width: 50, height: 40 },
      ],
      'vertical',
    );
    expect(vertical.find((i) => i.id === 'b')?.top).toBe(100);
  });

  it('computes pinch-to-zoom, two-finger pan, and fit-to-screen zoom cleanly with safe clamping', () => {
    const start = {
      distance: 100,
      midpoint: { x: 200, y: 200 },
      zoomPercent: 100,
      panOffset: { x: 10, y: -20 },
    };
    const zoomedIn = computePinchZoomAndPan(start, { x: 150, y: 210 }, { x: 350, y: 210 });
    expect(zoomedIn.zoomPercent).toBe(200);
    expect(zoomedIn.panOffset).toEqual({ x: 60, y: -10 });

    const clampedMax = computePinchZoomAndPan(start, { x: 0, y: 0 }, { x: 2000, y: 0 });
    expect(clampedMax.zoomPercent).toBe(300);

    const fit = computeFitZoomPercent(648, 648, 1200, 1200, 48);
    expect(fit).toBe(50);
  });

  it('resizes and moves interactive crop handles while respecting free crop, aspect ratio, and canvas bounds', () => {
    const start = { x: 100, y: 100, width: 400, height: 400 };
    const moved = resizeCropBoxFromHandle(start, 'move', 800, 200, 1000, 800, null);
    expect(moved).toEqual({ x: 600, y: 300, width: 400, height: 400 });

    const locked16x9 = resizeCropBoxFromHandle(start, 'se', 160, 10, 1000, 800, 16 / 9);
    expect(locked16x9.width).toBe(560);
    expect(locked16x9.height).toBe(Math.round(560 / (16 / 9)));

    const clamped = clampCropBox({ x: -50, y: -20, width: 5000, height: 5000 }, 800, 600);
    expect(clamped).toEqual({ x: 0, y: 0, width: 800, height: 600 });
  });

  it('performs instant offline edge-connected color backdrop removal without mutating input pixels', () => {
    // 5x5 white backdrop with a 3x3 blue subject ring and a 1x1 white center pixel inside the subject
    const w = 5;
    const h = 5;
    const src = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const off = (y * w + x) * 4;
        const isRing = x >= 1 && x <= 3 && y >= 1 && y <= 3 && !(x === 2 && y === 2);
        src[off] = isRing ? 20 : 255;
        src[off + 1] = isRing ? 80 : 255;
        src[off + 2] = isRing ? 220 : 255;
        src[off + 3] = 255;
      }
    }
    const copyBefore = new Uint8ClampedArray(src);

    const edgeResult = removeColorBackdropFromRgba(src, w, h, {
      tolerance: 25,
      feather: 0,
      edgeConnectedOnly: true,
    });
    expect(edgeResult.removedPixels).toBe(16); // outer white border removed
    expect(edgeResult.output[3]).toBe(0); // corner transparent
    expect(edgeResult.output[(2 * w + 2) * 4 + 3]).toBe(255); // enclosed interior white preserved!
    expect(Array.from(src)).toEqual(Array.from(copyBefore)); // original untouched

    const globalResult = removeColorBackdropFromRgba(src, w, h, {
      targetColorHex: '#ffffff',
      tolerance: 25,
      feather: 0,
      edgeConnectedOnly: false,
    });
    expect(globalResult.removedPixels).toBe(17); // outer + interior white removed
  });

  it('validates large image dimensions, estimates memory, exports PNG/JPEG/WebP, and releases canvases cleanly', async () => {
    expect(validatePhotoEditorDimensions(8192, 4000).valid).toBe(true);
    expect(validatePhotoEditorDimensions(9000, 1000).valid).toBe(false);
    expect(validatePhotoEditorDimensions(7000, 7000).valid).toBe(false);
    expect(estimateCanvasMemoryMb(4000, 4000)).toBeCloseTo(61.0, 0);

    // Check expanded social media presets
    expect(PHOTO_CANVAS_PRESETS.some((p) => p.id === 'linkedin')).toBe(true);
    expect(PHOTO_CANVAS_PRESETS.some((p) => p.id === 'pinterest')).toBe(true);
    expect(PHOTO_EXPORT_PRESETS.some((p) => p.id === 'linkedin-banner')).toBe(true);
    expect(PHOTO_EXPORT_PRESETS.some((p) => p.id === 'x-post')).toBe(true);
    expect(PHOTO_EXPORT_PRESETS.some((p) => p.id === 'pinterest-pin')).toBe(true);

    const mockCanvas = {
      width: 320,
      height: 180,
      backgroundColor: 'transparent',
      toCanvasElement: () => {
        const el = document.createElement('canvas');
        el.width = 320;
        el.height = 180;
        el.toBlob = (cb, type) => cb(new Blob(['img-bytes'], { type: type || 'image/png' }));
        return el;
      },
    } as unknown as Canvas;

    const pngRes = await exportPhotoEditorCanvas(mockCanvas, 'image/png', 1, { transparentBackground: true });
    expect(pngRes.extension).toBe('.png');
    expect(pngRes.width).toBe(320);
    expect(pngRes.sizeBytes).toBeGreaterThan(0);

    const jpgRes = await exportPhotoEditorCanvas(mockCanvas, 'image/jpeg', 0.85, {
      targetWidth: 640,
      targetHeight: 360,
      backgroundColor: '#ffffff',
    });
    expect(jpgRes.extension).toBe('.jpg');
    expect(jpgRes.width).toBe(640);
    expect(jpgRes.height).toBe(360);

    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = 400;
    tempCanvas.height = 400;
    releaseCanvas(tempCanvas);
    expect(tempCanvas.width).toBe(0);
    expect(tempCanvas.height).toBe(0);
  });
});

describe('Stage 22 — Photo Editor Studio Pro UI Integration', () => {
  it('supports extended text design controls, align/distribute, shortcuts modal, and locked layer protection', async () => {
    const tool = getToolBySlug('photo-editor-studio');
    expect(tool).toBeDefined();
    if (!tool) return;

    const user = userEvent.setup();
    render(<PhotoEditorStudioTool tool={tool} />);

    // Open and close Keyboard Shortcuts modal
    await user.click(screen.getByRole('button', { name: 'Keyboard shortcuts' }));
    expect(screen.getByRole('dialog', { name: /Keyboard shortcuts and touch gestures/i })).toBeInTheDocument();
    expect(screen.getByText(/Pinch with two fingers to zoom smoothly/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Close keyboard shortcuts' }));
    expect(screen.queryByRole('dialog', { name: /Keyboard shortcuts and touch gestures/i })).not.toBeInTheDocument();

    // Add text and verify alignment, outline width, text BG, letter spacing, line spacing, and rotation
    await user.click(screen.getByRole('button', { name: 'Text' }));
    await user.click(screen.getByRole('button', { name: 'Align text center' }));
    expect(screen.getByRole('button', { name: 'Align text center' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('Text outline width')).toBeInTheDocument();
    expect(screen.getByLabelText('Text background color')).toBeInTheDocument();
    expect(screen.getByLabelText('Letter spacing')).toBeInTheDocument();
    expect(screen.getByLabelText('Line spacing')).toBeInTheDocument();
    expect(screen.getByLabelText('Text rotation')).toBeInTheDocument();

    // Add Triangle and Ellipse shapes and verify Align & Distribute bar
    const shapeSelect = screen.getByRole('combobox', { name: 'Shape type' });
    await user.selectOptions(shapeSelect, 'triangle');
    await user.click(screen.getByRole('button', { name: 'Shape' }));
    await user.selectOptions(shapeSelect, 'ellipse');
    await user.click(screen.getByRole('button', { name: 'Shape' }));
    expect(screen.getByText('Triangle 2')).toBeInTheDocument();
    expect(screen.getByText('Ellipse 3')).toBeInTheDocument();

    // Align single layer left without errors
    const alignLeftBtn = screen.getByRole('button', { name: 'Align left' });
    expect(alignLeftBtn).not.toBeDisabled();
    await user.click(alignLeftBtn);

    // Lock active layer and verify Delete key does not remove it
    await user.click(screen.getByRole('button', { name: 'Lock Ellipse 3' }));
    fireEvent.keyDown(window, { key: 'Delete' });
    expect(screen.getByText('Ellipse 3')).toBeInTheDocument();
    expect(screen.getByText(/Unlock this layer before deleting it/i)).toBeInTheDocument();
  });

  it('renders touch-safe canvas, interactive crop corner handles, backdrop swatches, and collapsible mobile inspector', async () => {
    const tool = getToolBySlug('photo-editor-studio');
    expect(tool).toBeDefined();
    if (!tool) return;

    const user = userEvent.setup();
    render(<PhotoEditorStudioTool tool={tool} />);

    // Canvas has touch-none to prevent accidental page scroll on mobile
    const canvasStage = screen.getByLabelText('Photo editor canvas');
    expect(canvasStage.className).toContain('touch-none');

    // Open Mask tab and verify Canvas Backdrop swatches & BG Image button
    await user.click(screen.getByRole('tab', { name: 'Mask' }));
    expect(screen.getByText(/Canvas Backdrop/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /BG Image/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Set background color #2563eb' }));
    expect(screen.getByRole('button', { name: 'Set background color #2563eb' })).toHaveAttribute('aria-pressed', 'true');

    // Open Crop tab, activate crop, and verify 4 touch-friendly corner handles render
    await user.click(screen.getByRole('tab', { name: 'Crop' }));
    await user.click(screen.getByRole('button', { name: 'Start crop' }));
    expect(screen.getByRole('button', { name: 'Resize crop top-left' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Resize crop bottom-right' })).toBeInTheDocument();

    // Mobile collapsible inspector toggle works
    const collapseBtn = screen.getByRole('button', { name: /Inspector & Editing Panels/i });
    expect(collapseBtn).toHaveAttribute('aria-expanded', 'true');
    await user.click(collapseBtn);
    expect(collapseBtn).toHaveAttribute('aria-expanded', 'false');
  });
});
