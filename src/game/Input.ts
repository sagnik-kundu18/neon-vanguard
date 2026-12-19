export interface VirtualStick {
  active: boolean;
  pointerId: number | null;
  originX: number;
  originY: number;
  currentX: number;
  currentY: number;
  dx: number; // -1..1
  dy: number; // -1..1
  radius: number;
}

export class InputManager {
  public readonly moveStick: VirtualStick = {
    active: false,
    pointerId: null,
    originX: 0,
    originY: 0,
    currentX: 0,
    currentY: 0,
    dx: 0,
    dy: 0,
    radius: 56,
  };

  public readonly aimStick: VirtualStick = {
    active: false,
    pointerId: null,
    originX: 0,
    originY: 0,
    currentX: 0,
    currentY: 0,
    dx: 0,
    dy: 0,
    radius: 56,
  };

  public mouseX = 0;
  public mouseY = 0;
  public mouseDown = false;
  public isTouchDevice = false;

  private keys = new Set<string>();
  private dashQueued = false;
  private overdriveQueued = false;
  private canvas: HTMLCanvasElement | null = null;

  private onPause?: () => void;
  private onPerkSelect?: (index: number) => void;
  private onFirstGesture?: () => void;

  private handleKeyDown = (e: KeyboardEvent) => {
    this.onFirstGesture?.();
    const code = e.code;

    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      e.preventDefault();
    }

    if ((code === 'KeyP' || code === 'Escape') && !e.repeat) {
      this.onPause?.();
      return;
    }

    if (code === 'Digit1' && !e.repeat) { this.onPerkSelect?.(0); return; }
    if (code === 'Digit2' && !e.repeat) { this.onPerkSelect?.(1); return; }
    if (code === 'Digit3' && !e.repeat) { this.onPerkSelect?.(2); return; }

    if (code === 'Space' && !e.repeat) {
      this.dashQueued = true;
    }
    if (code === 'KeyE' && !e.repeat) {
      this.overdriveQueued = true;
    }

    this.keys.add(code);
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private handleBlur = () => {
    this.keys.clear();
    this.mouseDown = false;
    this.resetSticks();
  };

  private handleMouseMove = (e: MouseEvent) => {
    if (!this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    this.mouseX = e.clientX - rect.left;
    this.mouseY = e.clientY - rect.top;
  };

  private handleMouseDown = (e: MouseEvent) => {
    this.onFirstGesture?.();
    if (!this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    this.mouseX = e.clientX - rect.left;
    this.mouseY = e.clientY - rect.top;
    if (e.button === 0) this.mouseDown = true;
    if (e.button === 2) this.overdriveQueued = true;
  };

  private handleMouseUp = (e: MouseEvent) => {
    if (e.button === 0) this.mouseDown = false;
  };

  private handleContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private updateStick(stick: VirtualStick, x: number, y: number): void {
    const rawX = x - stick.originX;
    const rawY = y - stick.originY;
    const dist = Math.hypot(rawX, rawY);
    const maxR = stick.radius;
    if (dist > 0.001) {
      const clamped = Math.min(dist, maxR);
      stick.currentX = stick.originX + (rawX / dist) * clamped;
      stick.currentY = stick.originY + (rawY / dist) * clamped;
      const deadzone = 0.08;
      const norm = Math.min(1, dist / maxR);
      if (norm > deadzone) {
        stick.dx = (rawX / dist) * ((norm - deadzone) / (1 - deadzone));
        stick.dy = (rawY / dist) * ((norm - deadzone) / (1 - deadzone));
      } else {
        stick.dx = 0;
        stick.dy = 0;
      }
    } else {
      stick.currentX = stick.originX;
      stick.currentY = stick.originY;
      stick.dx = 0;
      stick.dy = 0;
    }
  }

  private handleTouchStart = (e: TouchEvent) => {
    this.isTouchDevice = true;
    this.onFirstGesture?.();
    if (!this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    const midX = rect.width * 0.5;

    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      const lx = t.clientX - rect.left;
      const ly = t.clientY - rect.top;

      if (lx < midX && !this.moveStick.active) {
        this.moveStick.active = true;
        this.moveStick.pointerId = t.identifier;
        this.moveStick.originX = lx;
        this.moveStick.originY = ly;
        this.moveStick.currentX = lx;
        this.moveStick.currentY = ly;
        this.moveStick.dx = 0;
        this.moveStick.dy = 0;
      } else if (lx >= midX && !this.aimStick.active) {
        this.aimStick.active = true;
        this.aimStick.pointerId = t.identifier;
        this.aimStick.originX = lx;
        this.aimStick.originY = ly;
        this.aimStick.currentX = lx;
        this.aimStick.currentY = ly;
        this.aimStick.dx = 0;
        this.aimStick.dy = 0;
      }
    }
  };

  private handleTouchMove = (e: TouchEvent) => {
    if (!this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      const lx = t.clientX - rect.left;
      const ly = t.clientY - rect.top;
      if (this.moveStick.active && t.identifier === this.moveStick.pointerId) {
        this.updateStick(this.moveStick, lx, ly);
      } else if (this.aimStick.active && t.identifier === this.aimStick.pointerId) {
        this.updateStick(this.aimStick, lx, ly);
      }
    }
  };

  private handleTouchEnd = (e: TouchEvent) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (this.moveStick.active && t.identifier === this.moveStick.pointerId) {
        this.moveStick.active = false;
        this.moveStick.pointerId = null;
        this.moveStick.dx = 0;
        this.moveStick.dy = 0;
      }
      if (this.aimStick.active && t.identifier === this.aimStick.pointerId) {
        this.aimStick.active = false;
        this.aimStick.pointerId = null;
        this.aimStick.dx = 0;
        this.aimStick.dy = 0;
      }
    }
  };

  public attach(
    canvas: HTMLCanvasElement,
    callbacks: {
      onPause: () => void;
      onPerkSelect: (index: number) => void;
      onFirstGesture: () => void;
    }
  ): void {
    this.canvas = canvas;
    this.onPause = callbacks.onPause;
    this.onPerkSelect = callbacks.onPerkSelect;
    this.onFirstGesture = callbacks.onFirstGesture;
    this.isTouchDevice =
      'ontouchstart' in window || Boolean(navigator.maxTouchPoints && navigator.maxTouchPoints > 0);
    this.mouseX = window.innerWidth * 0.5;
    this.mouseY = window.innerHeight * 0.35;

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    canvas.addEventListener('mousemove', this.handleMouseMove);
    canvas.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mouseup', this.handleMouseUp);
    canvas.addEventListener('contextmenu', this.handleContextMenu);
    canvas.addEventListener('touchstart', this.handleTouchStart, { passive: true });
    canvas.addEventListener('touchmove', this.handleTouchMove, { passive: true });
    canvas.addEventListener('touchend', this.handleTouchEnd, { passive: true });
    canvas.addEventListener('touchcancel', this.handleTouchEnd, { passive: true });
  }

  public detach(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    window.removeEventListener('mouseup', this.handleMouseUp);
    if (this.canvas) {
      this.canvas.removeEventListener('mousemove', this.handleMouseMove);
      this.canvas.removeEventListener('mousedown', this.handleMouseDown);
      this.canvas.removeEventListener('contextmenu', this.handleContextMenu);
      this.canvas.removeEventListener('touchstart', this.handleTouchStart);
      this.canvas.removeEventListener('touchmove', this.handleTouchMove);
      this.canvas.removeEventListener('touchend', this.handleTouchEnd);
      this.canvas.removeEventListener('touchcancel', this.handleTouchEnd);
      this.canvas = null;
    }
  }

  public getMoveVector(): { x: number; y: number } {
    if (this.moveStick.active) {
      return { x: this.moveStick.dx, y: this.moveStick.dy };
    }
    let x = 0;
    let y = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (x !== 0 && y !== 0) {
      const inv = 1 / Math.SQRT2;
      x *= inv;
      y *= inv;
    }
    return { x, y };
  }

  public getAimState(
    playerX: number,
    playerY: number,
    autoFireDesktop: boolean
  ): { angle: number | null; firing: boolean } {
    if (this.aimStick.active) {
      const mag = Math.hypot(this.aimStick.dx, this.aimStick.dy);
      if (mag > 0.14) {
        return {
          angle: Math.atan2(this.aimStick.dy, this.aimStick.dx),
          firing: true,
        };
      }
      return { angle: null, firing: false };
    }
    const angle = Math.atan2(this.mouseY - playerY, this.mouseX - playerX);
    return { angle, firing: this.mouseDown || autoFireDesktop };
  }

  public queueDash(): void {
    this.onFirstGesture?.();
    this.dashQueued = true;
  }

  public queueOverdrive(): void {
    this.onFirstGesture?.();
    this.overdriveQueued = true;
  }

  public consumeDash(): boolean {
    const v = this.dashQueued;
    this.dashQueued = false;
    return v;
  }

  public consumeOverdrive(): boolean {
    const v = this.overdriveQueued;
    this.overdriveQueued = false;
    return v;
  }

  public resetSticks(): void {
    this.moveStick.active = false;
    this.moveStick.pointerId = null;
    this.moveStick.dx = 0;
    this.moveStick.dy = 0;
    this.aimStick.active = false;
    this.aimStick.pointerId = null;
    this.aimStick.dx = 0;
    this.aimStick.dy = 0;
  }

  public resetAll(): void {
    this.keys.clear();
    this.mouseDown = false;
    this.dashQueued = false;
    this.overdriveQueued = false;
    this.resetSticks();
  }
}
