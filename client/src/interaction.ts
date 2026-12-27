import './interaction.css';

// The game and standalone guide have separate roots. Use the document so
// cards and dialogs rendered into portals follow the same interaction rules.
const controller = new AbortController();
const capture = { capture: true, signal: controller.signal };
import.meta.hot?.dispose(() => controller.abort());

function editable(target: EventTarget | null) {
  return target instanceof Element && (target.closest('input, textarea, select') ||
    (target instanceof HTMLElement && target.isContentEditable));
}

document.addEventListener('dragstart', event => {
  if (!editable(event.target)) event.preventDefault();
}, capture);

// With native drag disabled, releasing over the same control can produce a
// click even after a long drag. Leave touch scrolling and keyboard clicks alone.
let press: { control: Element; x: number; y: number; moved: boolean } | undefined;
document.addEventListener('pointerdown', event => {
  press = undefined;
  if (event.pointerType !== 'mouse' || event.button !== 0 || editable(event.target)) return;
  const control = event.target instanceof Element &&
    event.target.closest('a[href], button, [role="button"], summary, label');
  if (control) press = { control, x: event.clientX, y: event.clientY, moved: false };
}, capture);

document.addEventListener('pointermove', event => {
  if (!press || press.moved || !(event.buttons & 1) || event.pointerType !== 'mouse') return;
  press.moved = Math.hypot(event.clientX - press.x, event.clientY - press.y) > 6;
}, capture);

document.addEventListener('pointercancel', () => { press = undefined; }, capture);
document.addEventListener('click', event => {
  const previous = press;
  press = undefined;
  if (!previous?.moved || !event.detail || !(event.target instanceof Node)) return;
  if (!previous.control.contains(event.target)) return;
  event.preventDefault();
  event.stopPropagation();
}, capture);
