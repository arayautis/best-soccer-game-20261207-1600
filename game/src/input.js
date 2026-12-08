// VOLTA KINGS — input.js
// One job: turn the keyboard and the mouse into game verbs. The match
// reads this object every frame: which way to run, whether to sprint,
// and the edge-triggered presses — pass, through-ball, shoot, tackle —
// that fire once per key press, never once per frame held. The charge
// meter for a shot lives here too, so the render can draw it.

export function makeInput() {
  return {
    up: false,
    down: false,
    left: false,
    right: false,
    sprint: false,
    shootHeld: false,
    shootCharge: 0,
    passPressed: false,
    throughPressed: false,
    shootPressed: false,
    shootReleased: false,
    tacklePressed: false,
    mouseX: null,
    mouseY: null,
    mouseDown: false,
    anyKey: false,
    _keys: new Set(),
  };
}

const KEYMAP = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ShiftLeft: 'sprint',
  ShiftRight: 'sprint',
};

// Bind keyboard and mouse listeners to the window. `hooks` lets the
// caller react to menu keys (arrows, Enter, Escape, M, P, R) without this
// file knowing what a menu is.
export function bindInput(input, hooks = {}) {
  window.addEventListener('keydown', (e) => {
    if (e.repeat) {
      if (KEYMAP[e.code]) e.preventDefault();
      return;
    }
    input._keys.add(e.code);
    input.anyKey = true;
    const dir = KEYMAP[e.code];
    if (dir) {
      input[dir] = true;
      e.preventDefault();
    }
    // Verbs, edge-triggered: one press, one action.
    if (e.code === 'KeyX') {
      input.passPressed = true;
      e.preventDefault();
    }
    if (e.code === 'KeyZ') {
      input.throughPressed = true;
      e.preventDefault();
    }
    if (e.code === 'KeyC' || e.code === 'Space') {
      if (!input.shootHeld) {
        input.shootHeld = true;
        input.shootPressed = true;
        input.shootCharge = 0;
      }
      e.preventDefault();
    }
    if (e.code === 'KeyV') {
      input.tacklePressed = true;
      e.preventDefault();
    }
    if (e.code === 'KeyM' && hooks.onMute) hooks.onMute();
    if (e.code === 'KeyP' && hooks.onPause) hooks.onPause();
    if (e.code === 'Escape' && hooks.onPause) hooks.onPause();
    if (e.code === 'KeyR' && hooks.onRestart) hooks.onRestart();
    if (e.code === 'Enter' && hooks.onConfirm) hooks.onConfirm();
    if (e.code === 'ArrowUp' && hooks.onMenuUp) hooks.onMenuUp();
    if (e.code === 'ArrowDown' && hooks.onMenuDown) hooks.onMenuDown();
    if (e.code === 'ArrowLeft' && hooks.onMenuLeft) hooks.onMenuLeft();
    if (e.code === 'ArrowRight' && hooks.onMenuRight) hooks.onMenuRight();
  });

  window.addEventListener('keyup', (e) => {
    input._keys.delete(e.code);
    const dir = KEYMAP[e.code];
    if (dir) input[dir] = false;
    if (e.code === 'KeyC' || e.code === 'Space') {
      if (input.shootHeld) {
        input.shootHeld = false;
        input.shootReleased = true;
      }
    }
  });

  window.addEventListener('blur', () => {
    // Losing the window releases every key: no stuck sprinting.
    for (const dir of ['up', 'down', 'left', 'right', 'sprint']) input[dir] = false;
    input._keys.clear();
    if (input.shootHeld) {
      input.shootHeld = false;
      input.shootReleased = true;
    }
  });

  window.addEventListener('mousemove', (e) => {
    const rect = hooks.canvasRect?.();
    if (!rect) return;
    input.mouseX = ((e.clientX - rect.left) / rect.width) * 1280;
    input.mouseY = ((e.clientY - rect.top) / rect.height) * 720;
  });

  window.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    input.mouseDown = true;
    const rect = hooks.canvasRect?.();
    if (rect) {
      input.mouseX = ((e.clientX - rect.left) / rect.width) * 1280;
      input.mouseY = ((e.clientY - rect.top) / rect.height) * 720;
    }
    // Clicking aims and shoots, like holding the shoot key.
    if (!input.shootHeld) {
      input.shootHeld = true;
      input.shootPressed = true;
      input.shootCharge = 0;
    }
    if (hooks.onClick) hooks.onClick(input.mouseX, input.mouseY);
  });

  window.addEventListener('mouseup', (e) => {
    if (e.button !== 0) return;
    input.mouseDown = false;
    if (input.shootHeld) {
      input.shootHeld = false;
      input.shootReleased = true;
    }
  });

  window.addEventListener('contextmenu', (e) => e.preventDefault());
}

// Clear the edge-triggered presses at the end of a frame so a press that
// nobody consumed does not fire again next frame.
export function endFrameInput(input) {
  input.passPressed = false;
  input.throughPressed = false;
  input.shootPressed = false;
  input.shootReleased = false;
  input.tacklePressed = false;
  input.anyKey = false;
}
