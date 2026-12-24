/**
 * Il tema attivo ha il fondo scuro? Lo chiede chi disegna su canvas e sceglie
 * un colore a mano: lì i token CSS non bastano.
 *
 * ⚠️ Un posto solo: ogni `=== 'dark'` scritto in casa esclude in silenzio il
 * tema scuro successivo (Natale è stato il primo a pagarlo).
 */
export function temaScuro(): boolean {
  const tema = document.documentElement.dataset['theme'];
  return tema === 'dark' || tema === 'natale';
}
