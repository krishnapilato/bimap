import { TestBed } from '@angular/core/testing';
import { PasswordInput } from './password-input';

describe('Password input', () => {
  it('shows and hides the password without losing it', async () => {
    const fixture = TestBed.createComponent(PasswordInput);
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    const input = host.querySelector('input');
    const toggle = host.querySelector('button');
    if (!input || !toggle) throw new Error('Missing password controls');

    input.value = 'segreta123';
    input.dispatchEvent(new Event('input'));
    expect(input.type).toBe('password');
    expect(toggle.getAttribute('aria-label')).toBe('Show password');

    toggle.click();
    await fixture.whenStable();
    expect(input.type).toBe('text');
    expect(input.value).toBe('segreta123');
    expect(toggle.getAttribute('aria-label')).toBe('Hide password');
    expect(toggle.getAttribute('aria-pressed')).toBe('true');

    toggle.click();
    await fixture.whenStable();
    expect(input.type).toBe('password');
    expect(fixture.componentInstance.value()).toBe('segreta123');
  });
});
