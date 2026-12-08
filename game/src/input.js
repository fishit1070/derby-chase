// input.js — keyboard (and the on-screen buttons) in, game intents out.
// WASD/arrows move, Q pass, Space hold-and-release shoot, Shift sprint,
// E slide tackle, T switch player, P pause, R restart.
export function makeInput() {
  const inp = {
    keys: new Set(), pressed: new Set(),
    moveX: 0, moveY: 0, sprint: false,
    passQueued: false, shootStart: 0, shootHeld: false,
    tackleQueued: false, switchQueued: false,
  };
  const code = (e) => e.code;
  const onDown = (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!inp.keys.has(e.code)) inp.pressed.add(e.code);
    inp.keys.add(e.code);
    if (e.code === 'KeyQ') inp.passQueued = true;
    if (e.code === 'KeyE') inp.tackleQueued = true;
    if (e.code === 'KeyT') inp.switchQueued = true;
    if (e.code === 'Space' && !inp.shootHeld) { inp.shootHeld = true; inp.shootStart = performance.now(); }
  };
  const onUp = (e) => {
    inp.keys.delete(e.code);
    if (e.code === 'Space') inp.shootHeld = false;
  };
  window.addEventListener('keydown', onDown);
  window.addEventListener('keyup', onUp);
  inp.poll = () => {
    const k = inp.keys;
    const x = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    const y = (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0);
    inp.moveX = x; inp.moveY = y;
    inp.sprint = k.has('ShiftLeft') || k.has('ShiftRight');
  };
  inp.consume = (name) => {
    const v = inp[name];
    inp[name] = false;
    return v;
  };
  inp.wasPressed = (c) => {
    const v = inp.pressed.has(c);
    inp.pressed.delete(c);
    return v;
  };
  inp.charge = () => (inp.shootHeld ? (performance.now() - inp.shootStart) / 1000 : 0);
  return inp;
}
