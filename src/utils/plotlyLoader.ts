export type PlotlyData = Record<string, unknown>;
export interface PlotlyLayout extends Record<string, unknown> {
  xaxis?: Record<string, unknown>;
  yaxis?: Record<string, unknown>;
  yaxis2?: Record<string, unknown>;
}
export type PlotlyConfig = Record<string, unknown>;
export type PlotlyShape = Record<string, unknown>;
export type PlotlyAnnotation = Record<string, unknown>;

export interface PlotlyModule {
  newPlot: (
    root: HTMLElement,
    data: PlotlyData[],
    layout?: PlotlyLayout,
    config?: PlotlyConfig
  ) => Promise<unknown>;
  react: (
    root: HTMLElement,
    data: PlotlyData[],
    layout?: PlotlyLayout,
    config?: PlotlyConfig
  ) => Promise<unknown>;
  purge: (root: HTMLElement) => void;
  toImage: (
    root: HTMLElement,
    opts?: { format?: string; width?: number; height?: number; scale?: number }
  ) => Promise<string>;
}

let plotlyPromise: Promise<PlotlyModule> | null = null;
let plotlyInstance: PlotlyModule | null = null;

interface PlotlyRootElement extends HTMLDivElement {
  _fullLayout?: Record<string, unknown>;
}

const elGeneration = new WeakMap<HTMLElement, number>();
const elQueue = new WeakMap<HTMLElement, Promise<void>>();
const elInFlight = new WeakSet<HTMLElement>();
const elWaitCancel = new WeakMap<HTMLElement, () => void>();

function bumpGeneration(el: HTMLElement): number {
  const cancelWait = elWaitCancel.get(el);
  if (cancelWait) {
    elWaitCancel.delete(el);
    cancelWait();
  }
  const next = (elGeneration.get(el) ?? 0) + 1;
  elGeneration.set(el, next);
  return next;
}

function isBoxVisible(el: HTMLElement): boolean {
  return el.isConnected && el.clientWidth > 0 && el.clientHeight > 0;
}

function waitForVisibleBox(el: HTMLElement, expectedGen: number): Promise<boolean> {
  if (!el.isConnected || elGeneration.get(el) !== expectedGen) {
    return Promise.resolve(false);
  }
  if (isBoxVisible(el)) {
    return Promise.resolve(true);
  }

  return new Promise<boolean>((resolve) => {
    let settled = false;
    let observer: ResizeObserver | null = null;
    let rafId: number | null = null;

    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      if (observer) {
        observer.disconnect();
        observer = null;
      }
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (elWaitCancel.get(el) === cancel) {
        elWaitCancel.delete(el);
      }
      resolve(ok);
    };

    const cancel = () => finish(false);
    elWaitCancel.set(el, cancel);

    const checkNow = () => {
      if (!el.isConnected || elGeneration.get(el) !== expectedGen) {
        finish(false);
        return;
      }
      if (isBoxVisible(el)) {
        finish(true);
      }
    };

    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        checkNow();
      });
      observer.observe(el);
    }

    // Re-check once on next animation frame in case layout settled immediately after mount
    rafId = requestAnimationFrame(() => {
      rafId = null;
      checkNow();
    });
  });
}

export function getPlotly(): Promise<PlotlyModule> {
  if (plotlyInstance) return Promise.resolve(plotlyInstance);
  if (!plotlyPromise) {
    plotlyPromise = import('plotly.js-dist-min').then((mod) => {
      const resolved = ((mod as { default?: unknown }).default || mod) as PlotlyModule;
      plotlyInstance = resolved;
      return resolved;
    });
  }
  return plotlyPromise;
}

export function prefetchPlotly(): void {
  void getPlotly();
}

export function renderPlotlyChart(
  el: HTMLDivElement | null,
  data: PlotlyData[],
  layout: PlotlyLayout,
  config: PlotlyConfig = { responsive: true, displaylogo: false }
): Promise<void> {
  if (!el) return Promise.resolve();

  const myGen = bumpGeneration(el);
  const prev = elQueue.get(el) ?? Promise.resolve();

  const task = prev
    .catch(() => {})
    .then(async () => {
      if (!el.isConnected || elGeneration.get(el) !== myGen) return;

      const visible = await waitForVisibleBox(el, myGen);
      if (!visible || !el.isConnected || elGeneration.get(el) !== myGen) return;

      const Plotly = await getPlotly();
      if (!isBoxVisible(el) || elGeneration.get(el) !== myGen) return;

      const plotlyEl = el as PlotlyRootElement;
      elInFlight.add(el);
      try {
        const hasFullLayout = Boolean(plotlyEl._fullLayout && el.querySelector('.plot-container'));
        if (hasFullLayout) {
          try {
            await Plotly.react(el, data, layout, config);
          } catch {
            if (!isBoxVisible(el) || elGeneration.get(el) !== myGen) return;
            try {
              Plotly.purge(el);
            } catch {
              // ignore cleanup errors
            }
            await Plotly.newPlot(el, data, layout, config);
          }
        } else {
          await Plotly.newPlot(el, data, layout, config);
        }
      } catch {
        // Guard against transient DOM disconnect or aborted autoMargin calculations
      } finally {
        elInFlight.delete(el);
      }
    });

  elQueue.set(el, task);
  return task;
}

export function purgePlotlyChart(el: HTMLDivElement | null): void {
  if (!el) return;
  const purgeGen = bumpGeneration(el);

  if (!elInFlight.has(el)) {
    if (plotlyInstance) {
      try {
        plotlyInstance.purge(el);
      } catch {
        // ignore cleanup errors
      }
    }
    return;
  }

  const prev = elQueue.get(el) ?? Promise.resolve();
  const task = prev
    .catch(() => {})
    .then(() => {
      if (elGeneration.get(el) === purgeGen && plotlyInstance) {
        try {
          plotlyInstance.purge(el);
        } catch {
          // ignore cleanup errors
        }
      }
    });
  elQueue.set(el, task);
}

