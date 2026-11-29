export const GATE_REVEAL = Object.freeze({
  begins: 7.8,
  slitReady: 8.42,
  streetBegins: 9,
  fullyOpen: 10.92,
  returnsControl: 11.34,
  slit: .27,
});

export function gateOpeningAt(elapsed) {
  const { begins, slitReady, streetBegins, fullyOpen, slit } = GATE_REVEAL;
  const ease = (start, end) => {
    const t = Math.max(0, Math.min(1, (elapsed - start) / (end - start)));
    return t * t * (3 - 2 * t);
  };
  return slit * ease(begins, slitReady) + (1 - slit) * ease(streetBegins, fullyOpen);
}
