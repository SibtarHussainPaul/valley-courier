import type { CelebrationKind, InputSnapshot } from '../types/state';

const TRACKED_CODES = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ShiftLeft',
  'ShiftRight',
  'Space',
  'KeyE',
  'KeyH',
  'KeyV',
  'KeyM',
  'KeyN',
  'KeyT',
  'Digit1',
  'Digit2',
  'Digit3',
  'Digit4',
]);

export interface InputController {
  readonly sample: () => InputSnapshot;
  readonly setVirtualKey: (code: string, down: boolean) => void;
  readonly triggerVirtualAction: (code: string) => void;
  readonly requestLookLock: () => void;
  readonly releaseLookLock: () => void;
  readonly dispose: () => void;
}

export function createInputController(
  canvas: HTMLCanvasElement,
  onLockChange: (locked: boolean) => void,
  onFirstGesture: () => void,
): InputController {
  const heldKeys = new Set<string>();
  const virtualKeys = new Set<string>();
  let jumpQueued = false;
  let interactQueued = false;
  let cameraToggleQueued = false;
  let missionBoardQueued = false;
  let muteToggleQueued = false;
  let timeToggleQueued = false;
  let celebrationQueued: CelebrationKind | null = null;
  let lookDeltaX = 0;
  let lookDeltaY = 0;
  let pointerLocked = document.pointerLockElement === canvas;

  let activeLookTouchId: number | null = null;
  let lastTouchX = 0;
  let lastTouchY = 0;

  function queueEdgeAction(code: string): void {
    if (code === 'Space') {
      jumpQueued = true;
    } else if (code === 'KeyE') {
      interactQueued = true;
    } else if (code === 'KeyV') {
      cameraToggleQueued = true;
    } else if (code === 'KeyM') {
      missionBoardQueued = true;
    } else if (code === 'KeyN') {
      muteToggleQueued = true;
    } else if (code === 'KeyT') {
      timeToggleQueued = true;
    } else if (code === 'Digit1') {
      celebrationQueued = 'siuuu';
    } else if (code === 'Digit2') {
      celebrationQueued = 'knee-slide';
    } else if (code === 'Digit3') {
      celebrationQueued = 'griddy';
    } else if (code === 'Digit4') {
      celebrationQueued = 'airplane';
    }
  }

  function onKeyDown(event: KeyboardEvent): void {
    onFirstGesture();
    if (!TRACKED_CODES.has(event.code)) {
      return;
    }
    if (!heldKeys.has(event.code)) {
      queueEdgeAction(event.code);
    }
    if (event.code === 'Space') {
      event.preventDefault();
    }
    heldKeys.add(event.code);
  }

  function onKeyUp(event: KeyboardEvent): void {
    heldKeys.delete(event.code);
  }

  function onMouseMove(event: MouseEvent): void {
    if (!pointerLocked) {
      return;
    }
    lookDeltaX += event.movementX;
    lookDeltaY += event.movementY;
  }

  function onTouchStart(event: TouchEvent): void {
    onFirstGesture();
    if (activeLookTouchId !== null) {
      return;
    }
    const touch = event.changedTouches[0];
    if (touch === undefined) {
      return;
    }
    activeLookTouchId = touch.identifier;
    lastTouchX = touch.clientX;
    lastTouchY = touch.clientY;
  }

  function onTouchMove(event: TouchEvent): void {
    if (activeLookTouchId === null) {
      return;
    }
    for (let i = 0; i < event.changedTouches.length; i += 1) {
      const touch = event.changedTouches[i];
      if (touch !== undefined && touch.identifier === activeLookTouchId) {
        event.preventDefault();
        lookDeltaX += (touch.clientX - lastTouchX) * 1.4;
        lookDeltaY += (touch.clientY - lastTouchY) * 1.1;
        lastTouchX = touch.clientX;
        lastTouchY = touch.clientY;
        break;
      }
    }
  }

  function onTouchEnd(event: TouchEvent): void {
    if (activeLookTouchId === null) {
      return;
    }
    for (let i = 0; i < event.changedTouches.length; i += 1) {
      const touch = event.changedTouches[i];
      if (touch !== undefined && touch.identifier === activeLookTouchId) {
        activeLookTouchId = null;
        break;
      }
    }
  }

  function onPointerLockChange(): void {
    pointerLocked = document.pointerLockElement === canvas;
    onLockChange(pointerLocked);
  }

  function onWindowBlur(): void {
    heldKeys.clear();
    virtualKeys.clear();
    activeLookTouchId = null;
    jumpQueued = false;
    interactQueued = false;
    cameraToggleQueued = false;
    missionBoardQueued = false;
    muteToggleQueued = false;
    timeToggleQueued = false;
    celebrationQueued = null;
    lookDeltaX = 0;
    lookDeltaY = 0;
  }

  function onCanvasClick(): void {
    onFirstGesture();
    if (!pointerLocked && typeof canvas.requestPointerLock === 'function') {
      try {
        canvas.requestPointerLock();
      } catch {
        // Ignore on touch-only mobile browsers without pointer lock
      }
    }
  }

  function isDown(code: string): boolean {
    return heldKeys.has(code) || virtualKeys.has(code);
  }

  function setVirtualKey(code: string, down: boolean): void {
    onFirstGesture();
    if (!TRACKED_CODES.has(code)) {
      return;
    }
    if (down) {
      if (!virtualKeys.has(code)) {
        queueEdgeAction(code);
      }
      virtualKeys.add(code);
    } else {
      virtualKeys.delete(code);
    }
  }

  function triggerVirtualAction(code: string): void {
    onFirstGesture();
    if (!TRACKED_CODES.has(code)) {
      return;
    }
    queueEdgeAction(code);
  }

  function sample(): InputSnapshot {
    const forward = (isDown('KeyW') ? 1 : 0) - (isDown('KeyS') ? 1 : 0);
    const right = (isDown('KeyD') ? 1 : 0) - (isDown('KeyA') ? 1 : 0);
    const run = isDown('ShiftLeft') || isDown('ShiftRight');

    const snapshot: InputSnapshot = {
      forward,
      right,
      run,
      jumpPressed: jumpQueued,
      jumpHeld: isDown('Space'),
      interactPressed: interactQueued,
      hornHeld: isDown('KeyH'),
      cameraTogglePressed: cameraToggleQueued,
      missionBoardPressed: missionBoardQueued,
      muteTogglePressed: muteToggleQueued,
      timeTogglePressed: timeToggleQueued,
      celebrationPressed: celebrationQueued,
      lookDeltaX,
      lookDeltaY,
      pointerLocked,
    };

    jumpQueued = false;
    interactQueued = false;
    cameraToggleQueued = false;
    missionBoardQueued = false;
    muteToggleQueued = false;
    timeToggleQueued = false;
    celebrationQueued = null;
    lookDeltaX = 0;
    lookDeltaY = 0;

    return snapshot;
  }

  function requestLookLock(): void {
    onFirstGesture();
    if (!pointerLocked && typeof canvas.requestPointerLock === 'function') {
      try {
        canvas.requestPointerLock();
      } catch {
        // Ignore on touch-only mobile browsers
      }
    }
  }

  function releaseLookLock(): void {
    if (document.pointerLockElement === canvas) {
      document.exitPointerLock();
    }
  }

  function dispose(): void {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('mousemove', onMouseMove);
    window.removeEventListener('blur', onWindowBlur);
    document.removeEventListener('pointerlockchange', onPointerLockChange);
    canvas.removeEventListener('click', onCanvasClick);
    canvas.removeEventListener('touchstart', onTouchStart);
    canvas.removeEventListener('touchmove', onTouchMove);
    canvas.removeEventListener('touchend', onTouchEnd);
    canvas.removeEventListener('touchcancel', onTouchEnd);
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('blur', onWindowBlur);
  document.addEventListener('pointerlockchange', onPointerLockChange);
  canvas.addEventListener('click', onCanvasClick);
  canvas.addEventListener('touchstart', onTouchStart, { passive: true });
  canvas.addEventListener('touchmove', onTouchMove, { passive: false });
  canvas.addEventListener('touchend', onTouchEnd, { passive: true });
  canvas.addEventListener('touchcancel', onTouchEnd, { passive: true });

  return {
    sample,
    setVirtualKey,
    triggerVirtualAction,
    requestLookLock,
    releaseLookLock,
    dispose,
  };
}
