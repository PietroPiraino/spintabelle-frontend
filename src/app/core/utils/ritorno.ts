import { Signal, afterNextRender, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { destinazioneAmmessa } from './destinazioni';

/**
 * L'indirizzo di questa pagina coi suoi parametri, da ritrovare dopo l'accesso.
 * I parametri arrivano solo nel browser: l'HTML del build non li conosce.
 */
export function ritornoQui(percorso: string): Signal<string> {
  const dove = signal(percorso);
  afterNextRender(() => {
    const query = window.location.search;
    if (query) dove.set(percorso + query);
  });
  return dove.asReadonly();
}

/**
 * La pagina da cui si è arrivati ad «Accedi» o «Registrati» dal menu, che nel
 * collegamento non porta niente. `null` se non è una di quelle in elenco.
 */
export function paginaDiProvenienza(): string | null {
  const prima = inject(Router).currentNavigation()?.previousNavigation;
  return destinazioneAmmessa(prima?.finalUrl?.toString());
}
