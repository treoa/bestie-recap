import { useEffect, useRef } from 'react';

/** Screens are swapped without a page load, so focus has to be moved by hand. */
export function useFocusOnMount<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, []);
  return ref;
}
