import { applyGate, gateInputCount } from './gates';

it('AND is 1 only for two 1s', () => {
  expect(applyGate('AND', [0, 1])).toBe(0);
  expect(applyGate('AND', [1, 1])).toBe(1);
});

it('XOR is 1 only for exactly one 1', () => {
  expect(applyGate('XOR', [1, 0])).toBe(1);
  expect(applyGate('XOR', [1, 1])).toBe(0);
});

it('NOT takes one input', () => {
  expect(gateInputCount('NOT')).toBe(1);
  expect(applyGate('NOT', [0])).toBe(1);
});
