import { HttpClient, HttpContext, HttpContextToken } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import {
  Observable,
  ReplaySubject,
  catchError,
  finalize,
  map,
  of,
  shareReplay,
  switchMap,
  tap,
} from 'rxjs';
import { environment } from '../../../environments/environment';
import { CONDIZIONI_VERSIONE } from '../condizioni.constants';
import {
  AuthResponse,
  RegisterPayload,
  RegisterResult,
  User,
} from '../models/api.models';
import { roleSatisfies } from '../models/roles';

/** Marca le richieste che non devono innescare il refresh automatico sul 401. */
export const SKIP_REFRESH = new HttpContextToken<boolean>(() => false);

const API = environment.API_URL;

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);

  // Access token SOLO in memoria: mai in localStorage (XSS-safe).
  private readonly token = signal<string | null>(null);
  readonly user = signal<User | null>(null);
  /** true quando il tentativo di ripristino sessione all'avvio è concluso */
  readonly ready = signal(false);
  // Variante observable per i guard (toObservable su signal non emette
  // in modo affidabile nei guard con zoneless change detection)
  private readonly readySubject = new ReplaySubject<void>(1);
  readonly ready$ = this.readySubject.asObservable();

  // NB: il bootstrap NON parte dal costruttore — la chiamata HTTP passerebbe
  // dall'authInterceptor che inietta AuthService ancora in costruzione
  // (dipendenza circolare). Viene avviato da provideEnvironmentInitializer
  // in app.config.ts, sempre in background.

  readonly isAuthenticated = computed(() => this.user() !== null);
  /**
   * Ha accesso ai contenuti a pagamento (Pesce Rosso in su): i due tier, chi è
   * in staking, i coach, gli admin.
   *
   * ⚠️ Rank-based e non un elenco di uguaglianze: erano tre `===` scritti a
   * mano e un ruolo nuovo li lasciava validi, quindi Stakato e Coach — che
   * accedono a tutto — avrebbero visto l'upsell «Abbonati» su ogni pagina.
   * Nessun errore, nessun test rosso: solo la proposta sbagliata alla persona
   * sbagliata.
   */
  readonly isSubscriber = computed(() =>
    roleSatisfies(this.user()?.role, 'PESCE_ROSSO'),
  );
  /** Accesso pieno, high stakes compreso. */
  readonly isSqualo = computed(() => roleSatisfies(this.user()?.role, 'SQUALO'));
  /**
   * ⚠️ Uguaglianza STRETTA e non `roleSatisfies(..., 'ADMIN')`, benché
   * darebbero lo stesso risultato: è l'unico punto in cui il rango non aggiunge
   * nulla e l'uguaglianza è più difficile da allentare per sbaglio. Stessa
   * forma di `roleGuard(['ADMIN'])` in app.routes.ts.
   */
  readonly isAdmin = computed(() => this.user()?.role === 'ADMIN');
  /** Scadenza dell'abbonamento corrente (ISO) o null. */
  readonly subscriptionExpiresAt = computed(
    () => this.user()?.subscriptionExpiresAt ?? null,
  );
  /** Saldo punti BFF dell'utente loggato. */
  readonly points = computed(() => this.user()?.points ?? 0);
  /** Nome mostrato in interfaccia (fallback per account senza nickname) */
  readonly displayName = computed(
    () => this.user()?.nickname ?? this.user()?.email ?? '',
  );

  /**
   * Deve ancora accettare le condizioni d'uso correnti, prima di acquistare o di
   * aprire un contenuto. ⚠️ Stessa eccezione del server: l'amministratore no.
   */
  readonly condizioniDaAccettare = computed(() => {
    const u = this.user();
    return (
      u !== null &&
      u.role !== 'ADMIN' &&
      u.condizioniUsoVersione !== CONDIZIONI_VERSIONE
    );
  });

  private refreshInFlight$: Observable<string> | null = null;

  getToken(): string | null {
    return this.token();
  }

  /**
   * Ripristino silenzioso della sessione all'avvio: se il cookie di refresh
   * è valido otteniamo un nuovo access token, altrimenti restiamo sloggati.
   * Se il backend è lento (cold start di Render), dopo 8s l'interfaccia
   * mostra comunque lo stato sloggato: il ripristino continua in background
   * e, se riesce, l'header si aggiorna da solo.
   */
  bootstrap(): Observable<void> {
    const readyCap = setTimeout(() => this.markReady(), 8000);
    return this.refresh().pipe(
      switchMap(() => this.loadMe()),
      map(() => undefined),
      catchError(() => of(undefined)),
      finalize(() => {
        clearTimeout(readyCap);
        this.markReady();
      }),
    );
  }

  private markReady(): void {
    if (this.ready()) return;
    this.ready.set(true);
    this.readySubject.next();
  }

  /** `identifier` può essere l'email oppure il nome utente (nickname). */
  login(identifier: string, password: string): Observable<User> {
    return this.http
      .post<AuthResponse>(
        `${API}/auth/login`,
        { identifier, password },
        { withCredentials: true, context: new HttpContext().set(SKIP_REFRESH, true) },
      )
      .pipe(
        tap((res) => this.token.set(res.accessToken)),
        switchMap(() => this.loadMe()),
      );
  }

  /**
   * Registra l'accettazione delle condizioni d'uso, se serve ancora. Va messa
   * davanti all'operazione con uno `switchMap`: a chi le ha già accettate non
   * costa una chiamata.
   */
  accettaCondizioni(): Observable<void> {
    if (!this.condizioniDaAccettare()) return of(undefined);
    return this.http
      .post(`${API}/account/condizioni-uso`, { versione: CONDIZIONI_VERSIONE })
      .pipe(
        tap(() =>
          this.user.update((u) =>
            u ? { ...u, condizioniUsoVersione: CONDIZIONI_VERSIONE } : u,
          ),
        ),
        map(() => undefined),
      );
  }

  register(payload: RegisterPayload): Observable<RegisterResult> {
    return this.http.post<RegisterResult>(`${API}/auth/register`, payload);
  }

  resendVerification(email: string, dove?: string): Observable<unknown> {
    return this.http.post(`${API}/auth/resend-verification`, {
      email,
      ...(dove ? { dove } : {}),
    });
  }

  forgotPassword(email: string): Observable<unknown> {
    return this.http.post(`${API}/auth/forgot-password`, { email });
  }

  resetPassword(token: string, password: string): Observable<unknown> {
    // ⚠️ `SKIP_REFRESH`: chi recupera la password non è collegato, e un 401
    // manderebbe l'interceptor a rinnovare una sessione che non c'è e poi
    // all'accesso, senza una parola sul link scaduto.
    return this.http.post(
      `${API}/auth/reset-password`,
      { token, password },
      { context: new HttpContext().set(SKIP_REFRESH, true) },
    );
  }

  /** Refresh condiviso: N richiamanti concorrenti → una sola chiamata HTTP. */
  refresh(): Observable<string> {
    this.refreshInFlight$ ??= this.http
      .post<AuthResponse>(
        `${API}/auth/refresh`,
        {},
        { withCredentials: true, context: new HttpContext().set(SKIP_REFRESH, true) },
      )
      .pipe(
        map((res) => res.accessToken),
        tap((token) => this.token.set(token)),
        finalize(() => (this.refreshInFlight$ = null)),
        shareReplay(1),
      );
    return this.refreshInFlight$;
  }

  loadMe(): Observable<User> {
    return this.http
      .get<User>(`${API}/auth/me`)
      .pipe(tap((user) => this.user.set(user)));
  }

  logout(): Observable<unknown> {
    return this.http
      .post(`${API}/auth/logout`, {}, { withCredentials: true })
      .pipe(finalize(() => this.clearSession()));
  }

  // ----- Gestione account (diritti dell'interessato, GDPR) -----

  /** Export di tutti i propri dati (accesso/portabilità). */
  exportMyData(): Observable<unknown> {
    return this.http.get(`${API}/account/export`);
  }

  /** Rettifica email/nickname e/o preferenze; aggiorna l'utente in memoria. */
  updateProfile(patch: {
    email?: string;
    nickname?: string;
    notifyNewLessons?: boolean;
    /** Il nome in sala: stringa vuota = cancella (il server fa `$unset`). */
    nomeSala?: string;
    /** La firma di revisione (solo ADMIN): stringa vuota = cancella. */
    nomePubblicoRedazione?: string;
  }): Observable<User> {
    return this.http
      .patch<User>(`${API}/account/profile`, patch)
      .pipe(tap((user) => this.user.set(user)));
  }

  changePassword(
    currentPassword: string,
    newPassword: string,
  ): Observable<unknown> {
    return this.http.patch(`${API}/account/password`, {
      currentPassword,
      newPassword,
    });
  }

  /**
   * Cancellazione account e dati collegati (diritto all'oblio).
   *
   * ⚠️ `tap` sul solo SUCCESSO, non `finalize`: quello girava anche
   * sull'errore, e una cancellazione fallita (rete giù, 5xx a metà cascata)
   * buttava via la sessione lo stesso — l'utente leggeva «Cancellazione non
   * riuscita» su una pagina che si era svuotata, e premendo di nuovo la
   * richiesta partiva senza token. Con status 0 i token sul server sono
   * intatti: la sessione resta, e si può riprovare.
   */
  deleteAccount(): Observable<unknown> {
    return this.http
      .delete(`${API}/account`, { withCredentials: true })
      .pipe(tap({ next: () => this.clearSession() }));
  }

  clearSession(): void {
    this.token.set(null);
    this.user.set(null);
  }
}
