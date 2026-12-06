import { LEVELS } from './index';
import { evaluateSpec } from '../../engine/truth';

it.each(LEVELS.map(l => [l.id, l] as const))('%s reference circuit satisfies its spec', (_id, level) => {
  const r = evaluateSpec(level.reference, level.spec);
  expect(r.error).toBeNull();
  expect(r.allPass).toBe(true);
});
it('every level is reachable by its declared palette', () => {
  for (const l of LEVELS) {
    const used = l.reference.nodes.filter(n => n.kind === 'gate').map(n => n.gate);
    for (const g of used) expect(l.palette).toContain(g);
  }
});