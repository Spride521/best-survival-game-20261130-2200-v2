// input.js — keyboard and mouse, kept in one place so the rest of the game
// only ever reads plain state: which keys are down, where the mouse is in
// canvas coordinates, and which button was pressed.
//
// Pointer coordinates are converted through the canvas's on-screen size into
// its 1280x720 logical space, so gathering, attacking and placement agree
// with what is drawn even when the page scales the canvas.

export function createInput() {
  return {
    keys: new Set(),
    mouse: { x: 0, y: 0, down: false, downButton: 0, clicked: false, clickedButton: 0 },
  };
}

export function bindInput(input, canvas, onKey) {
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!e.repeat) {
      input.keys.add(e.code);
      if (onKey) onKey(e.code);
    }
  });
  window.addEventListener('keyup', (e) => input.keys.delete(e.code));
  // Losing the window must not leave a held button behind: clear the mouse
  // state too, or gathering/attacking would resume on return.
  window.addEventListener('blur', () => {
    input.keys.clear();
    input.mouse.down = false;
    input.mouse.downButton = 0;
    input.mouse.clicked = false;
    input.mouse.clickedButton = 0;
  });

  const track = (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouse.x = ((e.clientX - r.left) / r.width) * canvas.width;
    input.mouse.y = ((e.clientY - r.top) / r.height) * canvas.height;
  };
  canvas.addEventListener('mousemove', track);
  canvas.addEventListener('mousedown', (e) => {
    track(e);
    input.mouse.down = true;
    input.mouse.downButton = e.button;
    input.mouse.clicked = true;
    input.mouse.clickedButton = e.button;
  });
  window.addEventListener('mouseup', () => { input.mouse.down = false; });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
}
