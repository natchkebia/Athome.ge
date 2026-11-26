const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const hookExports = {};
const source = ts.transpileModule(fs.readFileSync('src/lib/ui/useDragClickGuard.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
vm.runInNewContext(source, { exports: hookExports, require: name => {
  assert.equal(name, 'react');
  return { useRef: value => ({ current: value }) };
}});
const guard = hookExports.useDragClickGuard();
const pointer = (x, y = 10, pointerId = 1) => ({ clientX: x, clientY: y, pointerId, button: 0 });
function click(detail = 1) {
  let prevented = false, stopped = false;
  guard.onClickCapture({ detail, preventDefault: () => prevented = true, stopPropagation: () => stopped = true });
  assert.equal(prevented, stopped, 'block both navigation and card actions');
  return prevented;
}
guard.onPointerDownCapture(pointer(10));
guard.onPointerMoveCapture(pointer(150));
guard.onPointerUpCapture(pointer(10));
assert.equal(click(), true, 'drag returning to origin must not open a product');
assert.equal(click(), true, 'late browser click remains blocked after Swiper resets');
assert.equal(click(0), false, 'keyboard activation remains available after dragging');
guard.onPointerDownCapture(pointer(10));
guard.onPointerUpCapture(pointer(12));
assert.equal(click(), false, 'a fresh ordinary click works immediately after a drag');
guard.onPointerDownCapture(pointer(10));
guard.onPointerUpCapture(pointer(30));
assert.equal(click(), true, 'movement detected on release also blocks navigation');
guard.onPointerDownCapture(pointer(10));
guard.onPointerMoveCapture(pointer(10, 50));
assert.equal(click(), true, 'vertical touch scrolling must not activate a card');
guard.onPointerDownCapture(pointer(10));
guard.onPointerMoveCapture(pointer(100, 10, 2));
assert.equal(click(), false, 'another pointer cannot invalidate a stationary click');
guard.onPointerCancelCapture();
assert.equal(click(), true, 'cancelled gestures cannot activate a card');
let nativePrevented = false;
guard.onDragStartCapture({ preventDefault: () => nativePrevented = true });
assert.equal(nativePrevented, true, 'native image/link dragging cannot steal Swiper gestures');
console.log('PASS: slider drag suppression, release/cancel, fresh click, keyboard, multiple pointers and native drag.');
