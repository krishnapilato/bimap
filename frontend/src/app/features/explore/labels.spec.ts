import { periodLabel, yearsLabel } from './labels';

describe('Period', () => {
  it.each([
    ['1898/00/00 ca - 1898/00/00 ca', '1898 ca'],
    ['1208 -', '1208'],
    ['Fine XV - Fine-XV', 'Fine XV'],
    ['- 1913/00/00 ante', '1913 ante'],
    ['1177/01/01 - 1744/12/31', '1177/01/01 – 1744/12/31'],
    ['sec. XII - sec. XVII', 'sec. XII – sec. XVII'],
  ])('reads %s', (published, label) => {
    expect(periodLabel(published)).toBe(label);
  });

  it('keeps only the years in the table', () => {
    expect(yearsLabel('1619/01/01 ca - 1898/12/31')).toBe('1619 ca – 1898');
    expect(yearsLabel('1921/01/28 post - 1921/10/04')).toBe('1921 post – 1921');
  });
});
