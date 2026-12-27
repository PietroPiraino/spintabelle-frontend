import { Injectable, inject, signal } from '@angular/core';
import { AdminHandsService } from './admin-hands.service';
import { AffiliationsService } from './affiliations.service';
import { CanaleService } from './canale.service';
import { LiveService } from './live.service';
import { NewsService } from './news.service';
import { ShopService } from './shop.service';
import { SubscriptionsService } from './subscriptions.service';

/**
 * Conteggi "in attesa di una decisione" per la dashboard admin: richieste di
 * abbonamento pending, affiliazioni in verifica e articoli in coda di
 * revisione. Alimenta i badge della sidebar e le card della Panoramica.
 *
 * Best-effort come il badge del tab affiliazioni: ogni chiamata degrada a
 * `null` (badge nascosto / "—") senza banner d'errore — il conteggio è un
 * accessorio e non deve rubare la banda errore delle liste.
 *
 * Le richieste non hanno un endpoint di conteggio: si riusa la lista con
 * `limit: 1` e si legge `Paginated.total` dall'envelope.
 */
@Injectable({ providedIn: 'root' })
export class AdminPendingService {
  private readonly affiliationsApi = inject(AffiliationsService);
  private readonly newsApi = inject(NewsService);
  private readonly handsApi = inject(AdminHandsService);
  private readonly subscriptionsApi = inject(SubscriptionsService);
  private readonly canaleApi = inject(CanaleService);
  private readonly liveApi = inject(LiveService);
  private readonly shopApi = inject(ShopService);

  readonly richieste = signal<number | null>(null);
  readonly affiliazioni = signal<number | null>(null);
  /** Articoli `IN_REVISIONE`: la coda della Redazione. */
  readonly redazione = signal<number | null>(null);
  /** Segnalazioni aperte sulle mani del Replayer. */
  readonly segnalazioni = signal<number | null>(null);
  /** Il video del canale in attesa di approvazione: 0 o 1, non serve altro. */
  readonly canale = signal<number | null>(null);
  /** Registrazioni non riuscite dell'ultima settimana. */
  readonly registrazioni = signal<number | null>(null);
  /** Ordini del Negozio ricevuti e non ancora spediti. */
  readonly ordini = signal<number | null>(null);

  /** Istante dell'ultimo refresh non forzato partito davvero. */
  private lastRefresh = 0;

  /**
   * Min-interval fra due refresh non forzati: la shell chiama `refresh()` a
   * ogni cambio di sezione, senza questo freno ogni click farebbe due chiamate.
   * Il prezzo è un badge che può restare ~30s stale dopo un'approvazione.
   */
  private static readonly MIN_INTERVAL_MS = 30_000;

  refresh(force = false): void {
    const now = Date.now();
    if (!force && now - this.lastRefresh < AdminPendingService.MIN_INTERVAL_MS) {
      return;
    }
    this.lastRefresh = now;

    this.subscriptionsApi
      .listRequests({ status: 'pending', page: 1, limit: 1 })
      .subscribe({
        next: (page) => this.richieste.set(page.total),
        error: () => this.richieste.set(null),
      });
    this.affiliationsApi.pendingCount().subscribe({
      next: (res) => this.affiliazioni.set(res.inVerifica),
      error: () => this.affiliazioni.set(null),
    });
    this.newsApi.pendingCount().subscribe({
      next: (res) => this.redazione.set(res.inCoda),
      error: () => this.redazione.set(null),
    });
    this.handsApi.segnalazioniAperte().subscribe({
      next: (res) => this.segnalazioni.set(res.count),
      error: () => this.segnalazioni.set(null),
    });
    this.canaleApi.pendingCount().subscribe({
      next: (res) => this.canale.set(res.inAttesa),
      error: () => this.canale.set(null),
    });
    this.liveApi.pendingCount().subscribe({
      next: (res) => this.registrazioni.set(res.registrazioniFallite),
      error: () => this.registrazioni.set(null),
    });
    this.shopApi.listOrders({ status: 'RICEVUTO', page: 1, limit: 1 }).subscribe({
      next: (page) => this.ordini.set(page.total),
      error: () => this.ordini.set(null),
    });
  }
}
