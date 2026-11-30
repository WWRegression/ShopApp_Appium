/**
 * Gesture helpers — pure motion only (finger / viewport / document scroll).
 * Element checks, clicks, and "scroll until found" live in element.helper.ts.
 *
 * ── Catalog ──────────────────────────────────────────────────────────────
 *
 * [Primitives — Native mobile:*Gesture]
 *   gestureByBoundary  Swipe/scroll inside a screen rectangle (left/top/width/height).
 *   gestureByElement   Swipe/scroll anchored to an element's bounds (elementId).
 *
 * [Native convenience]
 *   scrollDown         One-page Native list scroll down (scrollGesture).
 *   scrollListDown     Finger drag that brings the next list rows into view.
 *   scrollUp           Short W3C-pointer drag up — reveals Header/BNB after long pages.
 *   swipeToTop         Strong swipe toward top of screen.
 *   swipeByBoundary    Directional swipe in a boundary box.
 *   scrollByBoundary   Directional scroll in a boundary box, N attempts.
 *   scrollByElement    Directional scroll relative to an element.
 *
 * [WebView document — native gesture does NOT move the inner scroller]
 *   scrollWebViewDown      document.scrollBy ≈ 55% of viewport height.
 *   scrollElementToCenter  element.scrollIntoView({ block: "center", instant }).
 *
 * [Tap]
 *   tapAtCoordinates   mobile: clickGesture at raw (x, y).
 *   longPressElement   mobile: longClickGesture on an element.
 *
 * [Scroll measurement]
 *   getScrolledDistanceBetween  Pixels scrolled between two area reads.
 *
 * Layout: types → primitives → Native convenience → WebView → tap → scroll measurement.
 */

import { isWebViewContext } from './context.helper';
import type { AreaContent } from './element.helper';

// ── Types ────────────────────────────────────────────────────────────────

export type GestureDirection = 'up' | 'down' | 'left' | 'right';
export type GestureKind = 'swipe' | 'scroll';

export interface GestureBoundary {
  left: number;
  top: number;
  width: number;
  height: number;
}

const DEFAULT_BOUNDARY: GestureBoundary = { left: 100, top: 300, width: 200, height: 800 };

function gestureCommand(kind: GestureKind): 'mobile: swipeGesture' | 'mobile: scrollGesture' {
  return kind === 'swipe' ? 'mobile: swipeGesture' : 'mobile: scrollGesture';
}

// ── Primitives (Native mobile:*Gesture) ──────────────────────────────────

/**
 * Swipe or scroll inside a screen rectangle.
 * Prefer an explicit boundary; DEFAULT_BOUNDARY is only a fallback.
 */
export async function gestureByBoundary(
  kind: GestureKind,
  direction: GestureDirection,
  percent: number,
  boundary: Partial<GestureBoundary> = {},
  attempts = 1
): Promise<boolean> {
  const args = { ...DEFAULT_BOUNDARY, ...boundary, direction, percent };
  let canScrollMore = false;
  for (let i = 0; i < attempts; i++) {
    canScrollMore = Boolean(await driver.execute(gestureCommand(kind), args));
  }
  return canScrollMore;
}

/**
 * Swipe or scroll using an element's bounds as the gesture area (not an element click).
 */
export async function gestureByElement(
  kind: GestureKind,
  element: ChainablePromiseElement,
  direction: GestureDirection,
  percent: number
): Promise<void> {
  const el = await element;
  await driver.execute(gestureCommand(kind), { elementId: el.elementId, direction, percent });
}

// ── Native convenience ───────────────────────────────────────────────────

/** One-page Native list scroll down (mobile: scrollGesture); false once the list cannot scroll further. */
export async function scrollDown(): Promise<boolean> {
  return gestureByBoundary('scroll', 'down', 1, { left: 250, top: 400 });
}

/**
 * Finger moves up so the next rows enter the viewport.
 * `scrollGesture` reports "cannot scroll" on the PF list while rows are still below.
 */
export async function scrollListDown(): Promise<void> {
  const { width, height } = await driver.getWindowSize();
  const x = Math.floor(width / 2);
  const startY = Math.floor(height * 0.72);
  const endY = Math.floor(height * 0.4);

  await driver
    .action('pointer', { parameters: { pointerType: 'touch' } })
    .move({ x, y: startY, duration: 0 })
    .down()
    .pause(80)
    .move({ x, y: endY, duration: 500 })
    .up()
    .perform();
  await driver.pause(400);
}

/**
 * Short finger drag upward (content moves down) via W3C pointer.
 * Long pages hide Header/BNB; one nudge brings them back into view.
 */
export async function scrollUp(): Promise<void> {
  const { width, height } = await driver.getWindowSize();
  const x = Math.floor(width / 2);
  const startY = Math.floor(height * 0.42);
  const endY = Math.floor(height * 0.6);

  await driver
    .action('pointer', { parameters: { pointerType: 'touch' } })
    .move({ x, y: startY, duration: 0 })
    .down()
    .pause(50)
    .move({ x, y: endY, duration: 400 })
    .up()
    .perform();
  await driver.pause(300);
}

/**
 * Flings the page until it cannot scroll further — much faster than step scrolling.
 * A real fling in the screen middle (mobile: flingGesture), not UiScrollable — that picks the first scrollable, which can be a horizontal carousel.
 */
async function flingToLimit(direction: 'up' | 'down', maxSwings: number): Promise<void> {
  const { width, height } = await driver.getWindowSize();
  const area = { left: Math.floor(width * 0.1), top: Math.floor(height * 0.25), width: Math.floor(width * 0.8), height: Math.floor(height * 0.5) };
  for (let i = 0; i < maxSwings; i++) {
    // Returns false once the page cannot scroll any further
    const canScrollMore = await driver.execute('mobile: flingGesture', { ...area, direction, speed: 7500 }).catch(() => false);
    if (!canScrollMore) {
      return;
    }
  }
}

/** Flings the page to its end (e.g. Logout at the bottom of My Page). */
export async function flingToEnd(maxSwings = 5): Promise<void> {
  await flingToLimit('down', maxSwings);
}

/** Flings the page back to its start — for screens another test may have left scrolled down. */
export async function flingToStart(maxSwings = 5): Promise<void> {
  await flingToLimit('up', maxSwings);
}

/** Strong swipe toward the top of the screen (finger moves down). */
export async function swipeToTop(): Promise<void> {
  await gestureByBoundary('swipe', 'down', 0.95, { top: 300 });
}

/**
 * Directional swipe inside a boundary box.
 */
export async function swipeByBoundary(
  direction: GestureDirection,
  percent: number,
  boundary: Partial<GestureBoundary> = {}
): Promise<void> {
  await gestureByBoundary('swipe', direction, percent, boundary);
}

/**
 * Directional scroll inside a boundary box, repeated `attempts` times.
 */
export async function scrollByBoundary(
  direction: GestureDirection,
  percent: number,
  boundary: Partial<GestureBoundary> = {},
  attempts = 1
): Promise<void> {
  await gestureByBoundary('scroll', direction, percent, boundary, attempts);
}

/**
 * Directional scroll relative to an element's bounds (gesture area only).
 */
export async function scrollByElement(
  element: ChainablePromiseElement,
  direction: GestureDirection,
  percent: number
): Promise<void> {
  await gestureByElement('scroll', element, direction, percent);
}

// ── WebView document scroll ──────────────────────────────────────────────
// Native mobile:*Gesture does not move the inner WebView scroller.

/**
 * Scroll the WebView document down (~55% of window.innerHeight).
 * Brings lazy-rendered Hybris nodes into the DOM.
 */
export async function scrollWebViewDown(): Promise<void> {
  await driver.execute(
    `const root = document.scrollingElement || document.documentElement;
     root.scrollBy(0, Math.floor(window.innerHeight * 0.8));`
  );
  await driver.pause(400);
}

/**
 * Move the WebView viewport so `element` sits in the vertical center.
 * Pure scroll — does not click or assert existence.
 * `behavior: "instant"` so the call returns after the scroll has finished.
 */
export async function scrollElementToCenter(
  element: ChainablePromiseElement | WebdriverIO.Element
): Promise<void> {
  // Native context has no DOM: the JS call only fails and is retried (~1.6s per click)
  if (!(await isWebViewContext())) return;
  await driver.execute(
    'arguments[0].scrollIntoView({ behavior: "instant", block: "center" });',
    await element
  ).catch(() => undefined);
}

// ── Tap ──────────────────────────────────────────────────────────────────

/**
 * Quick one-page swipe down through adb (mobile: shell, needs relaxedSecurity).
 * For pages that snap one item per swipe (Offers KVs); call it inside withoutIdleWait, as moving KVs never go idle.
 */
export async function quickSwipeDown(): Promise<void> {
  const { width, height } = await driver.getWindowSize();
  const x = String(Math.floor(width / 2));
  await driver.execute('mobile: shell', {
    command: 'input',
    args: ['swipe', x, String(Math.floor(height * 0.75)), x, String(Math.floor(height * 0.2)), '300'],
  });
}

/**
 * Tap a raw screen coordinate (when the hit target is not the element bbox center).
 */
export async function tapAtCoordinates(x: number, y: number): Promise<void> {
  await driver.execute('mobile: clickGesture', { x, y });
}

/**
 * Drags inside the element by `distance` px, starting 30px in from its edge
 * (positive: from the bottom edge up, to see lower content; negative: from the top edge down).
 * Starting at the edge scrolls a scroll area inside a page instead of the page itself.
 */
export async function scrollWithinElement(element: ChainablePromiseElement, distance: number): Promise<void> {
  const { x, y } = await element.getLocation();
  const { width, height } = await element.getSize();
  const dragX = x + Math.round(width / 2);
  const startY = distance > 0 ? y + height - 30 : y + 30;
  await driver
    .action('pointer', { parameters: { pointerType: 'touch' } })
    .move({ x: dragX, y: startY, duration: 0 })
    .down()
    .pause(100)
    .move({ x: dragX, y: startY - distance, duration: 400 })
    // Holding before release stops a fling
    .pause(150)
    .up()
    .perform();
  await driver.pause(300);
}

/** Long press on an element (mobile: longClickGesture). */
export async function longPressElement(element: ChainablePromiseElement, durationMs = 2000): Promise<void> {
  await driver.execute('mobile: longClickGesture', { elementId: await element.elementId, duration: durationMs });
}

// ── Scroll measurement ───────────────────────────────────────────────────

/** Pixels scrolled between two area reads (getTextsAndButtonsInArea), from a text seen on both; 0 when nothing moved. */
export function getScrolledDistanceBetween(before: AreaContent, after: AreaContent, expected: number): number {
  if (after.snapshot === before.snapshot) {
    return 0;
  }
  const shifts: number[] = [];
  for (const text of after.texts) {
    for (const prev of before.texts.filter((p) => p.desc === text.desc)) {
      if (text.top > after.box.top && prev.top > before.box.top) {
        shifts.push(prev.top - text.top);
      } else if (text.bottom < after.box.bottom && prev.bottom < before.box.bottom) {
        shifts.push(prev.bottom - text.bottom);
      }
    }
  }
  if (shifts.length > 0) {
    // A repeated text can pair with the wrong one: take the most common shift
    const count = (n: number) => shifts.filter((s) => s === n).length;
    return shifts.reduce((a, b) => (count(b) > count(a) ? b : a));
  }
  // No whole text edge (a paragraph longer than the area): use a same-named button, else the expected distance
  for (const button of after.buttons.filter((b) => !b.cutTop && !b.cutBottom)) {
    const shift = before.buttons.filter((p) => p.name === button.name).map((p) => p.top - button.top).find((s) => Math.abs(s - expected) < 60);
    if (shift !== undefined) {
      return shift;
    }
  }
  return expected;
}
