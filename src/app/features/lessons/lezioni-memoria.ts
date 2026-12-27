import { Injectable } from '@angular/core';
import { Lesson } from '../../core/models/api.models';
import { FiltriLezioni, stessiFiltri } from './lezioni-indirizzo';

/** L'elenco com'era quando si è usciti dalla pagina. */
export interface ElencoLezioni {
  utente: string;
  filtri: FiltriLezioni;
  lezioni: Lesson[];
  pagina: number;
  total: number;
  hasMore: boolean;
}

/** Oltre questo tempo si rilegge: nel frattempo può essere uscita una lezione. */
const VALE_MS = 15 * 60_000;

/**
 * Tiene l'elenco mentre si va alle tabelle e si torna: senza, si ripartiva da
 * 24 lezioni e la pagina si fermava in un punto a caso.
 * ⚠️ Solo in memoria e per una sola persona: uscendo dal sito non resta niente.
 */
@Injectable({ providedIn: 'root' })
export class LezioniMemoria {
  private salvato: (ElencoLezioni & { at: number }) | null = null;

  salva(e: ElencoLezioni): void {
    this.salvato = { ...e, at: Date.now() };
  }

  riprendi(utente: string, filtri: FiltriLezioni): ElencoLezioni | null {
    const e = this.salvato;
    if (!e || e.utente !== utente || Date.now() - e.at > VALE_MS) return null;
    return stessiFiltri(e.filtri, filtri) ? e : null;
  }
}
