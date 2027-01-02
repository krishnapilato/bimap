import { typewriter } from './typewriter';

describe('typewriter', () => {
  it('shows the first word whole, rubs it out, and writes the next letter by letter, round and round', () => {
    const strokes = typewriter(['Bari', 'Asti']);
    const texts = Array.from({ length: 14 }, () => strokes.next().value.text);
    expect(texts).toEqual(['Bari', 'Bar', 'Ba', 'B', '', 'A', 'As', 'Ast', 'Asti', 'Ast', 'As', 'A', '', 'B']);
  });

  it('leaves a whole word long enough to be read, and knows it while it is half written', () => {
    const strokes = Array.from({ length: 9 }, ((all) => () => all.next().value)(typewriter(['Bari', 'Asti'])));
    const whole = strokes.filter(({ word, text }) => word === text);
    expect(Math.min(...whole.map(({ rest }) => rest))).toBeGreaterThan(1500);
    expect(strokes.at(6)).toMatchObject({ word: 'Asti', text: 'As' });
  });
});
