import { Injectable, signal } from '@angular/core';

/** A button shown in the toast, such as Undo. */
export interface ToastAction {
  label: string;
  run: () => void;
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  readonly message = signal('');
  readonly action = signal<ToastAction | null>(null);
  private timer?: ReturnType<typeof setTimeout>;

  /** Shows a message for three seconds, or longer when given a duration in milliseconds. */
  show(message: string, options: { action?: ToastAction; duration?: number } = {}): void {
    clearTimeout(this.timer);
    this.message.set(message);
    this.action.set(options.action ?? null);
    this.timer = setTimeout(() => this.dismiss(), options.duration ?? 3000);
  }

  dismiss(): void {
    clearTimeout(this.timer);
    this.message.set('');
    this.action.set(null);
  }

  /** Runs the toast's action and closes it. */
  act(): void {
    const action = this.action();
    this.dismiss();
    action?.run();
  }
}
