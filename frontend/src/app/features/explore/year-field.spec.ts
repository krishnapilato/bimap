import { TestBed } from '@angular/core/testing';
import { readYear, stepYear, YearField } from './year-field';

const LIMITS = { oldest: -2_000_000, newest: 2026 };

describe('a year of the filter', () => {
  it('reads what is typed, in either way of writing a year before Christ', () => {
    expect(['1500', ' 5 BC', '5bc', '-5', '2,000 BC'].map((text) => readYear(text, LIMITS))).toEqual([1500, -5, -5, -5, -2000]);
  });

  it('reads no year in an empty or a wrong text', () => {
    expect(['', '  ', 'abc', '15th', '12.5', '-'].map((text) => readYear(text, LIMITS))).toEqual([null, null, null, null, null, null]);
  });

  it('goes back to the limit when out of it', () => {
    expect(['9999', '3,000,000 BC'].map((text) => readYear(text, LIMITS))).toEqual([2026, -2_000_000]);
    expect(stepYear(2000, 1, 1500, LIMITS)).toBe(2026);
  });

  it('starts from a sensible year when empty, then goes fifty by fifty', () => {
    expect(stepYear(null, 1, 1500, LIMITS)).toBe(1500);
    expect(stepYear(null, -1, 1500, LIMITS)).toBe(1500);
    expect(stepYear(1500, 1, 1500, LIMITS)).toBe(1550);
    expect(stepYear(1500, -1, 1500, LIMITS)).toBe(1450);
  });
});

describe('the field of a year', () => {
  function render(year: number | null = null) {
    const fixture = TestBed.createComponent(YearField);
    for (const [name, value] of Object.entries({ label: 'From year', placeholder: 'from', start: 1500, limits: LIMITS, year })) fixture.componentRef.setInput(name, value);
    const asked: (number | null)[] = [];
    fixture.componentInstance.yearChange.subscribe((next) => { asked.push(next); });
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const field = element.querySelector('input');
    if (!field) throw new Error('no field');
    const type = (text: string) => { field.value = text; field.dispatchEvent(new Event('change')); };
    return { fixture, field, type, asked, up: element.querySelector('button') };
  }

  it('goes to 1500 at the first arrow, by the mouse or by the key', () => {
    const mouse = render();
    mouse.up?.click();
    expect([mouse.field.value, mouse.asked]).toEqual(['1500', [1500]]);
    const key = render();
    key.field.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    expect([key.field.value, key.asked]).toEqual(['1500', [1500]]);
  });

  it('shows a year before Christ as one, never as a negative number', () => {
    expect(render(-5).field.value).toBe('5 BC');
    const { field, type, asked } = render();
    type('-300');
    expect([field.value, asked]).toEqual(['300 BC', [-300]]);
  });

  it('asks for nothing when what is typed is no year, and empties the field', () => {
    const { field, type, asked } = render();
    type('abc');
    expect([field.value, asked]).toEqual(['', []]);
  });

  it('asks for no year when it is emptied', () => {
    const { type, asked } = render(1500);
    type('');
    expect(asked).toEqual([null]);
  });
});
