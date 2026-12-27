import { Injectable, PLATFORM_ID, computed, effect, inject, signal, untracked } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { catchError, of } from 'rxjs';
import { LiveSession, ProssimaLivePubblica } from '../../../core/models/api.models';
import { AuthService } from '../../../core/services/auth.service';
import { LiveService } from '../../../core/services/live.service';
import {
  orologio,
  quandoEsteso,
  quandoManca,
  sessioneInEvidenza,
  statoSessione,
} from '../stato-sessione';

/** Cosa dice la riga della prossima lezione, già in italiano. */
export interface VistaProssimaLive {
  stato: 'ora' | 'imminente' | 'programmata';
  /** La parte in grassetto. */
  capo: string;
  /** Il resto: titolo e orario, o l'invito. */
  resto: string;
  /** Il verbo in fondo («Entra»), se c'è qualcosa da fare adesso. */
  azione: string | null;
  link: string[];
}

/** Dopo quanto una lettura si rifà rientrando in una pagina che la usa. */
const FRESCA_MS = 60_000;

/**
 * La prossima lezione dal vivo, per chiunque guardi: una fonte sola per la riga
 * della home e per il suo pulsante principale.
 *
 * - senza account: `GET /live/prossima` (inizio, durata, «in corso»);
 * - con un account: l'elenco di /live, che sa anche cosa è sbloccato.
 *
 * ⚠️ Il TITOLO compare solo a chi può entrare: contiene spesso il nickname di
 * uno studente.
 *
 * ⚠️ Solo nel browser: scritta nell'HTML del build direbbe, una settimana dopo,
 * una data passata. E solo a sessione PRONTA: prima si mostrerebbe la versione
 * di chi non ha un account a un abbonato, per poi cambiarla sotto i suoi occhi.
 */
@Injectable({ providedIn: 'root' })
export class ProssimaLiveService {
  private readonly auth = inject(AuthService);
  private readonly api = inject(LiveService);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly adesso = orologio();

  private readonly pubblica = signal<ProssimaLivePubblica | null>(null);
  private readonly elenco = signal<LiveSession[] | null>(null);
  /** Una pagina che la mostra è aperta. */
  private readonly richiesta = signal(0);
  private letta = { per: '', at: 0 };
  /** La risposta è arrivata: da qui «nessuna riga» vuol dire «nessuna live». */
  readonly pronta = signal(false);

  constructor() {
    effect(() => {
      if (!this.browser || !this.richiesta() || !this.auth.ready()) return;
      const chi = this.auth.user()?.id ?? 'anonimo';
      untracked(() => this.leggi(chi));
    });
  }

  /** Da chiamare entrando in una pagina che mostra la prossima lezione. */
  aggiorna(): void {
    this.richiesta.update((n) => n + 1);
  }

  private leggi(chi: string): void {
    const ora = Date.now();
    if (this.letta.per === chi && ora - this.letta.at < FRESCA_MS) return;
    this.letta = { per: chi, at: ora };
    // cambiando utente la risposta di prima non vale più
    this.pubblica.set(null);
    this.elenco.set(null);
    this.pronta.set(false);
    // un errore = nessuna riga: è un promemoria, non deve lamentarsi in home
    if (chi === 'anonimo')
      this.api
        .prossima()
        .pipe(catchError(() => of({ prossima: null })))
        .subscribe((r) => {
          if (this.letta.per !== chi) return;
          this.pubblica.set(r.prossima);
          this.pronta.set(true);
        });
    else
      this.api
        .getSessions()
        .pipe(catchError(() => of([] as LiveSession[])))
        .subscribe((r) => {
          if (this.letta.per !== chi) return;
          this.elenco.set(r);
          this.pronta.set(true);
        });
  }

  private readonly evidenza = computed(() =>
    sessioneInEvidenza(this.elenco() ?? [], this.adesso()),
  );

  /** La sala in cui si può entrare ORA, o `null`. */
  readonly salaAperta = computed<string[] | null>(() => {
    const s = this.evidenza();
    return s?.mode === 'LIVEKIT' &&
      s.canJoinLive &&
      statoSessione(s, this.adesso()) === 'ora'
      ? ['/live', s.id, 'stanza']
      : null;
  });

  readonly vista = computed<VistaProssimaLive | null>(() => {
    const s = this.evidenza();
    if (s) return s.locked ? this.senzaTitolo(s, true) : this.perChiEntra(s);
    const p = this.pubblica();
    if (!p) return null;
    return this.senzaTitolo(
      // la sala è l'unico genere di lezione che la rotta pubblica racconta
      { startsAt: p.inizio, durationMin: p.durataMin ?? undefined, mode: 'LIVEKIT' },
      false,
    );
  });

  private senzaTitolo(
    s: Pick<LiveSession, 'startsAt' | 'durationMin' | 'mode'>,
    haAccount: boolean,
  ): VistaProssimaLive | null {
    const stato = statoSessione(s, this.adesso());
    if (stato === 'terminata') return null;
    const link = [haAccount ? '/abbonati' : '/live'];
    if (stato === 'ora')
      return {
        stato,
        capo: 'Lezione in corso adesso',
        resto: haAccount ? 'Abbonati per entrare' : 'Scopri come partecipare',
        azione: null,
        link,
      };
    return {
      stato,
      capo: 'Prossima lezione dal vivo',
      resto: quandoEsteso(s.startsAt, this.adesso()),
      azione: null,
      link,
    };
  }

  private perChiEntra(s: LiveSession): VistaProssimaLive | null {
    const stato = statoSessione(s, this.adesso());
    if (stato === 'terminata') return null;
    const inSala = s.mode === 'LIVEKIT' && !!s.canJoinLive;
    // il link di una sessione esterna sta in /live: qui non si esce dal sito
    const link = inSala ? ['/live', s.id, 'stanza'] : ['/live'];
    if (stato === 'ora')
      return { stato, capo: 'In diretta ora', resto: s.title, azione: 'Entra', link };
    if (stato === 'imminente')
      return {
        stato,
        capo: `Comincia ${quandoManca(s, this.adesso())}`,
        resto: s.title,
        azione: 'Entra',
        link,
      };
    return {
      stato,
      capo: 'Prossima lezione',
      resto: `${s.title}, ${quandoEsteso(s.startsAt, this.adesso())}`,
      azione: null,
      link: ['/live'],
    };
  }
}
