import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { quotaInterceptor } from './quota';

describe('Quota', () => {
  const url = `${environment.apiUrl}/assets`;
  let time = Date.UTC(2026, 11, 27);

  beforeEach(() => {
    // Every test starts on a later day, with nothing sent and nothing refused.
    time += 2 * 86_400_000;
    vi.useFakeTimers({ now: time });
    TestBed.configureTestingModule({ providers: [provideHttpClient(withInterceptors([quotaInterceptor])), provideHttpClientTesting()] });
  });
  afterEach(() => vi.useRealTimers());

  const ask = (address = url) => {
    let status = 0;
    TestBed.inject(HttpClient).get(address).subscribe({ error: (error: { status: number }) => { status = error.status; } });
    return () => status;
  };

  it('sends nothing more until the time the API gave', () => {
    const api = TestBed.inject(HttpTestingController);
    ask();
    api.expectOne(url).flush({ detail: 'No.' }, { status: 429, statusText: '', headers: { 'Retry-After': '600' } });
    expect(ask()()).toBe(429);
    api.expectNone(url);
    ask('other.json');
    api.expectOne('other.json');
    vi.advanceTimersByTime(600_000);
    ask();
    api.expectOne(url);
  });

  it('stops by itself after its share of a minute', () => {
    const api = TestBed.inject(HttpTestingController);
    for (let index = 0; index < 100; index++) ask();
    expect(ask()()).toBe(429);
    expect(api.match(url)).toHaveLength(100);
    vi.advanceTimersByTime(60_000);
    ask();
    expect(api.match(url)).toHaveLength(1);
  });
});
