import { useCallback, useRef } from 'react';

/**
 * Reusable "scroll to the first invalid field" helper.
 *
 * Fields register a DOM node under the same key the API/validation uses. On a
 * failed submit the nodes for every invalid field are sorted by their real
 * document order (not by object key order), the first one is scrolled into
 * view and focused when it can hold focus.
 */
export default function useScrollToError() {
  const fieldsRef = useRef(new Map());

  const registerField = useCallback(
    (name) => (node) => {
      if (!node) {
        fieldsRef.current.delete(name);
        return;
      }
      fieldsRef.current.set(name, node);
    },
    []
  );

  const scrollToFirstError = useCallback((errors = {}) => {
    const targets = [...fieldsRef.current.entries()].filter(([name]) => Boolean(errors[name]));
    if (targets.length === 0) return false;

    targets.sort((a, b) => {
      const relation = a[1].compareDocumentPosition(b[1]);
      if (relation & Node.DOCUMENT_POSITION_FOLLOWING) return -1;
      if (relation & Node.DOCUMENT_POSITION_PRECEDING) return 1;
      return 0;
    });

    const target = targets[0][1];
    const focusable = target.matches('input, select, textarea')
      ? target
      : target.querySelector('input, select, textarea') ||
        target.querySelector('button, [href], [tabindex]');

    focusable?.focus?.({ preventScroll: true });
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return true;
  }, []);

  return { registerField, scrollToFirstError };
}
