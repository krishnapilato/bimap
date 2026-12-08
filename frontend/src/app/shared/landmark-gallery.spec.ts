import '../../../public/landmarks/gallery.js';

describe('Live heritage photograph', () => {
  let gallery: HTMLElement;
  const image = {
    title: 'File:Lodi Vecchio - Santa Maria (002) - 2025-09-30 15-04-35 001.jpg',
    imageinfo: [{ thumburl: 'https://thumb.wikimedia.org/test.jpg', descriptionurl: 'https://commons.wikimedia.org/wiki/File:Example.jpg',
      extmetadata: { LicenseShortName: { value: 'CC BY-SA 4.0' }, LicenseUrl: { value: 'https://creativecommons.org/licenses/by-sa/4.0/' }, Artist: { value: '<a href="https://example.com">Photographer</a>' } } }],
  };

  beforeEach(() => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ query: { pages: [image] } }), { status: 200 }));
    gallery = document.createElement('bimap-landmarks');
    document.body.append(gallery);
    gallery.dataset['api'] = 'https://commons.wikimedia.org/w/api.php';
  });
  afterEach(() => { gallery.remove(); vi.restoreAllMocks(); sessionStorage.clear(); });

  it('retrieves random Italian heritage and removes filenames, counters and dates from the caption', async () => {
    await vi.waitFor(() => expect(gallery.querySelector('img')?.src).toBe('https://thumb.wikimedia.org/test.jpg'));
    gallery.querySelector('img')?.dispatchEvent(new Event('load'));
    await vi.waitFor(() => expect(gallery.querySelector('.landmark-city')?.textContent).toBe('Lodi Vecchio - Santa Maria'));
    expect(gallery.querySelector('.landmark-credit')?.textContent).toContain('Photographer');
    expect(gallery.querySelector('.landmark-controls')).toBeNull();
    const message = gallery.querySelector('.landmark-message');
    if (!message) throw new Error('Missing photo status');
    expect(message.hasAttribute('hidden')).toBe(true);
    const request = vi.mocked(fetch).mock.calls[0]?.[0];
    expect(typeof request === 'string' || request instanceof URL).toBe(true);
    const url = request instanceof Request ? request.url : String(request);
    expect(url).toContain('in+Italy');
    expect(url).toContain('iiurlwidth=960');
  });
});

describe('Live heritage photograph after in-app navigation', () => {
  const page = (name: string) => ({
    title: `File:${name}.jpg`,
    imageinfo: [{ thumburl: `https://thumb.wikimedia.org/${name}.jpg`, descriptionurl: `https://commons.wikimedia.org/wiki/File:${name}.jpg`,
      extmetadata: { LicenseShortName: { value: 'CC0' }, LicenseUrl: { value: 'https://creativecommons.org/publicdomain/zero/1.0/' }, Artist: { value: 'Photographer' } } }],
  });
  const mockPhotos = (...names: string[]) => vi.spyOn(globalThis, 'fetch')
    .mockImplementation(() => Promise.resolve(new Response(JSON.stringify({ query: { pages: names.map(page) } }), { status: 200 })));
  let gallery: HTMLElement;

  afterEach(() => { gallery.remove(); vi.restoreAllMocks(); sessionStorage.clear(); });

  it('loads once the endpoint is bound after the element is connected', async () => {
    mockPhotos('Late binding');
    gallery = document.createElement('bimap-landmarks');
    document.body.append(gallery);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(gallery.querySelector('.landmark-message p')?.textContent).not.toContain('unavailable');

    gallery.dataset['api'] = 'https://commons.wikimedia.org/w/api.php';
    await vi.waitFor(() => expect(gallery.querySelector('img')?.src).toBe('https://thumb.wikimedia.org/Late%20binding.jpg'));
    gallery.querySelector('img')?.dispatchEvent(new Event('load'));
    await vi.waitFor(() => expect(gallery.querySelector('.landmark-message')?.hasAttribute('hidden')).toBe(true));
  });

  it('moves on to another photograph when a thumbnail fails', async () => {
    mockPhotos('Broken thumbnail', 'Working thumbnail');
    gallery = document.createElement('bimap-landmarks');
    gallery.dataset['api'] = 'https://commons.wikimedia.org/w/api.php';
    document.body.append(gallery);
    const image = () => gallery.querySelector('img');
    await vi.waitFor(() => expect(image()?.src).toMatch(/thumbnail\.jpg$/));
    const first = image()?.src;
    image()?.dispatchEvent(new Event('error'));
    await vi.waitFor(() => expect(image()?.src).not.toBe(first));
    image()?.dispatchEvent(new Event('load'));
    await vi.waitFor(() => expect(gallery.querySelector('.landmark-message')?.hasAttribute('hidden')).toBe(true));
    expect(gallery.querySelector('.landmark-retry')?.hasAttribute('hidden')).toBe(true);
  });
});
