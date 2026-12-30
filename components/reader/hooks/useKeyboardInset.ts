import { useEffect, useState, type RefObject } from 'react';

/** Quanto do pé de `ref` o teclado de toque cobre, em pixels: ele não muda a altura da página. */
export function useKeyboardInset(ref: RefObject<HTMLElement | null>, active: boolean): number {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const view = window.visualViewport;
    if (!active || !view) return;
    const measure = () => {
      const bottom = ref.current?.getBoundingClientRect().bottom ?? 0;
      // Com zoom de pinça a área visível também encolhe, sem teclado nenhum.
      setInset(view.scale > 1.01 ? 0 : Math.max(0, Math.round(bottom - view.offsetTop - view.height)));
    };
    measure();
    view.addEventListener('resize', measure);
    view.addEventListener('scroll', measure);
    return () => {
      view.removeEventListener('resize', measure);
      view.removeEventListener('scroll', measure);
      setInset(0);
    };
  }, [ref, active]);
  return inset;
}
