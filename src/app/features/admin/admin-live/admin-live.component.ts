import { DatePipe, NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  LESSON_CATEGORIES,
  LESSON_CATEGORY_LABELS,
  LessonCategory,
  LessonStakes,
  LiveMode,
  LiveSession,
  LiveSessionPayload,
} from '../../../core/models/api.models';
import { AdminUsersService } from '../../../core/services/admin-users.service';
import { LessonsService } from '../../../core/services/lessons.service';
import { LiveService } from '../../../core/services/live.service';
import { TagPickerComponent } from '../../../shared/ui/tag-picker/tag-picker.component';
import { apiErrorMessage } from '../../../core/utils/http-error';
import { IconComponent } from '../../../shared/ui/icon/icon.component';
import { Conduttore, elencoConduttori } from '../conduttori';
import { ModalComponent } from '../../../shared/ui/modal/modal.component';
import {
  orologio,
  quandoManca,
  statoSessione,
  StatoSessione,
} from '../../../shared/live/stato-sessione';

@Component({
  selector: 'app-admin-live',
  imports: [
    ReactiveFormsModule,
    DatePipe,
    NgTemplateOutlet,
    RouterLink,
    TagPickerComponent,
    IconComponent,
    ModalComponent,
  ],
  templateUrl: './admin-live.component.html',
  styleUrls: [
    '../admin-shared.scss',
    '../admin-table.scss',
    '../admin-modale.scss',
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminLiveComponent {
  private readonly fb = inject(FormBuilder);
  private readonly liveApi = inject(LiveService);
  private readonly lessonsApi = inject(LessonsService);
  private readonly usersApi = inject(AdminUsersService);

  protected readonly sessions = signal<LiveSession[] | null>(null);

  /**
   * Chi può condurre una live: admin e coach, per il campo «Conduce».
   * `null` = non ancora caricato; si carica alla prima apertura del form.
   */
  protected readonly conduttori = signal<Conduttore[] | null>(null);
  protected readonly conduttoriErrore = signal(false);

  /**
   * Il conduttore attuale non è fra admin e coach (un utente promosso per una
   * sessione, o un ruolo cambiato dopo): senza un'opzione sua, la tendina lo
   * mostrerebbe vuoto — cioè direbbe «nessuno» su una sessione che ce l'ha.
   */
  protected readonly conduttoreFuoriElenco = computed(() => {
    const id = (this.valori() as { hostUserId?: string }).hostUserId;
    const elenco = this.conduttori();
    return !!id && !!elenco && !elenco.some((c) => c.id === id);
  });

  private caricaConduttori(): void {
    if (this.conduttori() !== null) return;
    this.conduttoriErrore.set(false);
    elencoConduttori(this.usersApi).subscribe({
      next: (c) => this.conduttori.set(c),
      error: () => this.conduttoriErrore.set(true),
    });
  }
  protected readonly listLoading = signal(false);
  protected readonly listError = signal<string | null>(null);

  /** L'orologio condiviso con la pagina pubblica. */
  private readonly adesso = orologio();

  protected stato(s: LiveSession): StatoSessione {
    return statoSessione(s, this.adesso());
  }

  /** Solo quando aggiunge qualcosa: «fra 5 giorni» accanto alla data no. */
  protected quandoBreve(s: LiveSession): string {
    const q = quandoManca(s, this.adesso());
    return q.endsWith('giorni') ? '' : q;
  }

  protected registrazioneInCorso(s: LiveSession): boolean {
    return ['STARTING', 'ACTIVE', 'PROCESSING'].includes(s.recordingState ?? '');
  }

  /**
   * Il sotto-testo della cella d'identità: dove si tiene la sessione e quanto
   * dura, più l'argomento.
   *
   * ⚠️ Era composto NEL TEMPLATE con due `@if`, e da lì non si poteva bindare a
   * un `title`: servirebbe riscrivere la stessa composizione una seconda volta,
   * e due copie divergono al primo ritocco — con il tooltip che finisce per
   * dire qualcosa di diverso dal testo che copre. Una funzione sola, due usi.
   */
  protected sotto(s: LiveSession): string {
    const dove = s.mode === 'LIVEKIT' ? 'On-site' : s.platform || 'Esterna';
    const argomento = s.stakes === 'HIGH' ? 'High stakes' : 'Low stakes';
    return [dove, s.durationMin ? `${s.durationMin} min` : '', argomento]
      .filter(Boolean)
      .join(' · ');
  }

  /**
   * Le sessioni in programma e in corso, dalla più IMMINENTE.
   *
   * ⚠️ Il server ordina `{startsAt: -1}` quando l'admin chiede `includePast`,
   * cioè le passate finivano SOPRA le future: aprendo la sezione si vedeva
   * l'archivio e bisognava scorrere per trovare la prossima live. Qui l'ordine
   * si ricompone lato client perché «prima le future crescenti, poi le passate
   * decrescenti» non è esprimibile in un solo `.sort()` di Mongo — servirebbero
   * due query o un'aggregazione, per un elenco che il server tronca comunque a
   * 200 righe.
   */
  protected readonly prossime = computed(() =>
    (this.sessions() ?? [])
      .filter((s) => this.stato(s) !== 'terminata')
      .sort(
        (a, b) =>
          new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime(),
      ),
  );

  /**
   * Le passate, dalla più recente, in un blocco richiudibile.
   *
   * ⚠️ Richiuse ma NON nascoste dietro un filtro: è da qui che si pubblicano i
   * VOD, e con un filtro segmentato una registrazione pronta non si vedrebbe
   * finché non si cambia vista. Il conteggio nel riassunto è ciò che dice se
   * vale la pena aprirlo.
   */
  protected readonly passate = computed(() =>
    (this.sessions() ?? [])
      .filter((s) => this.stato(s) === 'terminata')
      .sort(
        (a, b) =>
          new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime(),
      ),
  );

  /** Quante passate hanno una registrazione pronta da pubblicare. */
  protected readonly daPubblicare = computed(
    () => this.passate().filter((s) => s.recordingState === 'READY').length,
  );

  /**
   * Quante registrazioni non riuscite nell'ultima settimana: la stessa finestra
   * del badge (`FALLITE_GIORNI` nel backend). Dopo, il file non c'è più.
   */
  protected readonly fallite = computed(() => {
    const limite = this.adesso() - 7 * 86_400_000;
    return this.passate().filter(
      (s) =>
        s.recordingState === 'FAILED' &&
        new Date(s.startsAt).getTime() >= limite,
    ).length;
  });

  protected readonly editingId = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly publishing = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly feedback = signal<string | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    title: [
      '',
      [Validators.required, Validators.minLength(3), Validators.maxLength(200)],
    ],
    description: ['', [Validators.maxLength(2000)]],
    // (nessuna `categoria` qui: è un campo della LEZIONE e vive nel form di
    // pubblicazione; CreateLiveSessionDto non la conosce e forbidNonWhitelisted
    // risponderebbe 400 se la mandassimo — fino al 16/09/2026 c'era un
    // controllo morto, mai mostrato né inviato, con un commento che prometteva
    // una scelta che la modale non offre)
    stakes: ['LOW' as LessonStakes, Validators.required],
    startsAt: ['', Validators.required],
    // 75 minuti e registrazione accesa: è come si fanno quasi tutte (27/12/2026).
    // Dimenticare la registrazione vuol dire perdere la lezione.
    durationMin: [75],
    platform: ['', [Validators.maxLength(80)]],
    // ⚠️ Default On-site (decisione owner, 16/09/2026: le live si fanno tutte
    // nella sala del sito, Zoom/Discord è l'eccezione). Il backend NON cambia
    // il suo default (mode assente ⇒ EXTERNAL, compatibilità coi client
    // vecchi): questo form manda sempre `mode`, quindi il default vive qui.
    mode: ['LIVEKIT' as LiveMode, Validators.required],
    recordingEnabled: [true],
    // Chi conduce (id utente, '' = nessuno): può chiudere e riaprire la sala
    // oltre agli admin. ⚠️ Per una lezione condotta da un COACH va indicato, o
    // a fine lezione la sala la chiude solo un admin (12/10/2026).
    hostUserId: [''],
    // ⚠️ I validatori di joinUrl DEVONO concordare col default di `mode` qui
    // sopra: LIVEKIT lo ignora, quindi nasce senza; required + pattern glieli
    // mette `setJoinUrlValidators` quando si sceglie EXTERNAL. Con
    // `Validators.required` scritto qui il form nuovo sarebbe INVALIDO su un
    // campo che il template nemmeno mostra.
    joinUrl: ['', []],
  });

  /**
   * ⚠️ `sporco` da `toSignal(valueChanges)` e mai da un `computed` che legge
   * `form.value`: un FormGroup non è un signal, quindi quel computed non si
   * ricalcola mai e resterebbe `false` per sempre — Escape butterebbe via il
   * digitato, cioè il difetto che l'input previene.
   */
  private readonly baseline = signal('');
  private readonly valori = toSignal(this.form.valueChanges, {
    initialValue: this.form.getRawValue() as Record<string, unknown>,
  });
  protected readonly sporco = computed(
    () => JSON.stringify(this.valori()) !== this.baseline(),
  );

  /** La modale del form è aperta: `null` chiusa, `''` creazione, id modifica. */
  protected readonly formAperto = signal<string | null>(null);

  /**
   * La sessione in modifica e quella in pubblicazione, RILETTE dall'elenco.
   *
   * ⚠️ Mai una copia congelata: dopo un salvataggio `load()` sostituisce
   * l'array, e una copia mostrerebbe lo stato di prima sotto il titolo nuovo —
   * qui pesa doppio, perché `recordingState` decide quali comandi compaiono.
   */
  protected readonly sessioneAperta = computed(() => {
    const id = this.editingId();
    if (!id) return null;
    return this.sessions()?.find((s) => s.id === id) ?? null;
  });

  protected readonly sessionePub = computed(() => {
    const id = this.publishPanelId();
    if (!id) return null;
    return this.sessions()?.find((s) => s.id === id) ?? null;
  });

  /** Una frase dentro la modale: «copia di…», «creata, scrivi la prossima». */
  protected readonly notaForm = signal<string | null>(null);

  /**
   * I valori proposti di una sessione nuova.
   *
   * ⚠️ La coppia «mode + validatori di joinUrl» si ripristina INSIEME: dopo la
   * modifica di una EXTERNAL, un reset che lasciasse `required` sul link
   * riporterebbe il form in uno stato che la tendina non mostra.
   */
  private ripristinaForm(): void {
    this.form.reset({
      stakes: 'LOW',
      durationMin: 75,
      mode: 'LIVEKIT',
      recordingEnabled: true,
      hostUserId: '',
    });
    this.setJoinUrlValidators('LIVEKIT');
  }

  protected creaNuova(): void {
    this.editingId.set(null);
    this.ripristinaForm();
    this.notaForm.set(null);
    this.error.set(null);
    this.feedback.set(null);
    this.baseline.set(JSON.stringify(this.form.getRawValue()));
    this.caricaConduttori();
    this.formAperto.set('');
  }

  constructor() {
    this.load();
  }

  /** joinUrl è obbligatorio solo per le sessioni EXTERNAL; LIVEKIT lo ignora. */
  private setJoinUrlValidators(mode: LiveMode): void {
    const c = this.form.controls.joinUrl;
    c.setValidators(
      mode === 'EXTERNAL'
        ? [Validators.required, Validators.pattern(/^https?:\/\/.+/)]
        : [],
    );
    c.updateValueAndValidity();
  }

  protected onModeChange(): void {
    this.setJoinUrlValidators(this.form.controls.mode.value);
  }

  private load(): void {
    this.listLoading.set(true);
    this.listError.set(null);
    // includePast: l'admin vede e gestisce anche le sessioni passate
    this.liveApi.getSessions(true).subscribe({
      next: (sessions) => {
        this.sessions.set(sessions);
        this.listLoading.set(false);
      },
      error: (err: unknown) => {
        this.listLoading.set(false);
        this.listError.set(
          apiErrorMessage(err, 'Caricamento sessioni non riuscito.'),
        );
      },
    });
  }

  /** ISO → valore per input[type=datetime-local] in ora LOCALE. */
  private toLocalInput(iso: string): string {
    const d = new Date(iso);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  /**
   * La stessa sessione, una settimana dopo.
   *
   * Parte da ciò che c'è scritto nel form, quindi vale anche dopo un ritocco. Da
   * una sessione vecchia si va avanti di settimana in settimana fino alla prima
   * data futura: proporre una data già passata sarebbe un errore da correggere
   * ogni volta.
   */
  protected duplica(): void {
    const c = this.form.controls;
    const d = new Date(c.startsAt.value);
    if (!Number.isNaN(d.getTime())) {
      do d.setDate(d.getDate() + 7);
      while (d.getTime() <= Date.now());
      c.startsAt.setValue(this.toLocalInput(d.toISOString()));
    }
    const titolo = c.title.value;
    this.editingId.set(null);
    this.confermaElimina.set(false);
    this.confermaRiapri.set(false);
    this.error.set(null);
    this.notaForm.set(
      `Copia di «${titolo}», una settimana dopo. Controlla data e titolo, poi crea.`,
    );
    // Baseline vuota: la copia non è ancora salvata, ed Escape deve chiederlo.
    this.baseline.set('');
    this.formAperto.set('');
  }

  protected edit(session: LiveSession): void {
    this.editingId.set(session.id);
    this.notaForm.set(null);
    this.feedback.set(null);
    this.error.set(null);
    this.form.patchValue({
      title: session.title,
      description: session.description ?? '',
      stakes: session.stakes,
      startsAt: this.toLocalInput(session.startsAt),
      durationMin: session.durationMin ?? 75,
      platform: session.platform ?? '',
      mode: session.mode,
      recordingEnabled: session.recordingEnabled ?? false,
      joinUrl: session.joinUrl ?? '',
      hostUserId: session.hostUserId ?? '',
    });
    this.setJoinUrlValidators(session.mode);
    // ⚠️ La baseline si scrive DOPO il patch, o la modale nasce già sporca e
    // il primo Escape chiede conferma senza che si sia digitato nulla.
    this.baseline.set(JSON.stringify(this.form.getRawValue()));
    this.confermaRiapri.set(false);
    this.caricaConduttori();
    this.formAperto.set(session.id);
  }

  protected cancelEdit(): void {
    this.formAperto.set(null);
    this.confermaElimina.set(false);
    this.confermaRiapri.set(false);
    this.editingId.set(null);
    this.notaForm.set(null);
    this.ripristinaForm();
    this.error.set(null);
  }

  /** `altra`: dopo la creazione il form resta aperto per la prossima. */
  protected submit(altra = false): void {
    if (this.form.invalid || this.saving()) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    this.feedback.set(null);

    const v = this.form.getRawValue();
    const payload: LiveSessionPayload = {
      title: v.title,
      description: v.description.trim() || undefined,
      stakes: v.stakes,
      // datetime-local (ora locale) → ISO UTC
      startsAt: new Date(v.startsAt).toISOString(),
      durationMin: v.durationMin || undefined,
      platform: v.platform.trim() || undefined,
      mode: v.mode,
      // joinUrl solo per EXTERNAL; LIVEKIT genera la stanza on-site lato backend
      joinUrl: v.mode === 'EXTERNAL' ? v.joinUrl : undefined,
      // registrazione solo per LIVEKIT
      recordingEnabled: v.mode === 'LIVEKIT' ? v.recordingEnabled : undefined,
    };
    const id = this.editingId();
    // Chi conduce, solo per la sala on-site. «Nessuno» in creazione non si
    // manda; in modifica si manda `null`, che lo TOGLIE (l'assenza lo
    // lascerebbe com'era). Mai `''`: `@IsMongoId` la rifiuterebbe con un 400.
    if (v.mode === 'LIVEKIT')
      payload.hostUserId = v.hostUserId || (id ? null : undefined);

    const request$ = id
      ? this.liveApi.update(id, payload)
      : this.liveApi.create(payload);

    request$.subscribe({
      next: () => {
        this.saving.set(false);
        if (altra && !id) {
          // Restano orario, conduttore e argomento: di una serie cambiano
          // titolo e data. ⚠️ Il titolo si svuota, ed è obbligatorio: una
          // seconda pressione distratta non crea un doppione.
          this.form.patchValue({ title: '', description: '' });
          this.form.markAsUntouched();
          this.baseline.set(JSON.stringify(this.form.getRawValue()));
          this.notaForm.set(
            `«${v.title}» creata. Scrivi la prossima: controlla la data.`,
          );
          this.load();
          return;
        }
        // ⚠️ Prima si chiude, poi si scrive: la banda di successo vive nella
        // PAGINA, e scriverla col dialog aperto la metterebbe dietro il
        // fondale (il `<dialog>` è in top layer).
        this.cancelEdit();
        this.feedback.set(id ? 'Sessione aggiornata.' : 'Sessione creata.');
        this.load();
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.error.set(apiErrorMessage(err, 'Salvataggio non riuscito.'));
      },
    });
  }

  /**
   * ⚠️ Conferma IN LINEA al posto del `confirm()` nativo: quello è un riquadro
   * di sistema che non si stila, non si legge nel contesto della modale, e su
   * alcune configurazioni il browser lo sopprime — nel qual caso il ramo
   * «annulla» non è raggiungibile e la sessione sparisce al primo clic.
   */
  protected readonly confermaElimina = signal(false);

  protected remove(session: LiveSession): void {
    this.confermaElimina.set(false);
    this.saving.set(true);
    this.liveApi.remove(session.id).subscribe({
      next: () => {
        this.saving.set(false);
        this.cancelEdit();
        this.feedback.set('Sessione eliminata.');
        this.load();
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.error.set(apiErrorMessage(err, 'Eliminazione non riuscita.'));
      },
    });
  }

  /**
   * Riapre una live chiusa (anche per errore): il rientro torna possibile.
   * Prima di questo comando l'unico rimedio era creare una sessione nuova, con
   * presenze e registrazione divise su due sessioni (12/10/2026).
   */
  protected readonly confermaRiapri = signal(false);
  protected readonly riaprendo = signal(false);

  protected riapri(session: LiveSession): void {
    if (this.riaprendo()) return;
    this.confermaRiapri.set(false);
    this.riaprendo.set(true);
    this.error.set(null);
    this.liveApi.reopenLive(session.id).subscribe({
      next: () => {
        this.riaprendo.set(false);
        // Prima si chiude, poi si scrive: la banda vive nella PAGINA.
        this.cancelEdit();
        this.feedback.set(
          `Sala riaperta: «${session.title}». Chi ha accesso può rientrare dalla pagina delle live.`,
        );
        this.load();
      },
      error: (err: unknown) => {
        this.riaprendo.set(false);
        this.error.set(apiErrorMessage(err, 'Riapertura non riuscita.'));
      },
    });
  }

  /** Etichetta leggibile dello stato registrazione. */
  protected recLabel(state: string | undefined): string {
    return (
      {
        STARTING: 'in avvio',
        ACTIVE: 'in corso',
        PROCESSING: 'in elaborazione',
        READY: 'pronta da pubblicare',
        DONE: 'pubblicata',
        FAILED: 'fallita',
      }[state ?? ''] ?? state ?? ''
    );
  }

  /** Riprocessa una registrazione fallita (rifà ingest dal file su R2). */
  protected retryRecording(session: LiveSession): void {
    this.feedback.set(null);
    this.error.set(null);
    this.liveApi.retryRecording(session.id).subscribe({
      next: () => {
        this.feedback.set('Riprocessamento avviato.');
        this.load();
      },
      error: (err: unknown) =>
        this.error.set(apiErrorMessage(err, 'Riprocessamento non riuscito.')),
    });
  }

  // ── Pubblicazione della registrazione come lezione ──────────────────────--
  //
  // Modale di pubblicazione (`app-modal`, dall'08/09/2026 come ogni altra
  // sezione del pannello): il titolo e la descrizione della live diventano
  // quelli della lezione quasi mai tali e quali, e i tag prima non erano
  // proponibili affatto. Precompilare qui sostituisce il giro "modifica live →
  // salva → pubblica → tab Lezioni → modifica per i tag".

  /** Sessione con il pannello di pubblicazione aperto (una alla volta). */
  protected readonly publishPanelId = signal<string | null>(null);
  protected readonly categorie = LESSON_CATEGORIES;
  protected readonly categoryLabels = LESSON_CATEGORY_LABELS;
  protected readonly knownTags = signal<string[]>([]);
  protected readonly selectedTags = signal<string[]>([]);

  protected readonly publishForm = this.fb.nonNullable.group({
    title: [
      '',
      [Validators.required, Validators.minLength(3), Validators.maxLength(200)],
    ],
    description: ['', [Validators.maxLength(2000)]],
    // ⚠️ Precompilata su «Sessioni dal vivo» ma modificabile: è la categoria in
    // cui gli studenti cercano una registrazione, anche quando la sessione
    // parlava di preflop. Il backend applica lo stesso ripiego se non arriva.
    categoria: ['sessioni-live' as LessonCategory, Validators.required],
    stakes: ['LOW' as LessonStakes, Validators.required],
    freePreview: [false],
    videoDate: ['', Validators.required],
    // avvisa = @everyone su Discord + email agli abbonati del tier
    notify: [true],
  });

  protected openPublish(session: LiveSession): void {
    this.feedback.set(null);
    this.error.set(null);
    this.publishForm.reset({
      title: session.title,
      description: session.description ?? '',
      categoria: 'sessioni-live',
      stakes: session.stakes,
      freePreview: false,
      // data della live: nella grande maggioranza dei casi è già quella giusta
      videoDate: session.startsAt.slice(0, 10),
      notify: true,
    });
    // ⚠️ Nessun tag preselezionato. Fino al 16/09/2026 qui c'era `['live']`,
    // il marcatore che il backend aggiungeva comunque: l'owner l'ha tolto
    // («ormai le facciamo tutte dal vivo e non è necessario per la ricerca
    // degli utenti») — a classificare la VOD è la categoria «Sessioni dal
    // vivo», precompilata nel form qui sopra. I tag sono solo quelli scelti.
    this.selectedTags.set([]);
    this.publishPanelId.set(session.id);
    if (this.knownTags().length === 0)
      this.lessonsApi.getTags().subscribe({
        next: (tags) => this.knownTags.set(tags),
      });
  }

  protected closePublish(): void {
    this.publishPanelId.set(null);
  }

  /** Pubblica la registrazione con le correzioni del pannello. */
  protected confirmPublish(session: LiveSession): void {
    if (this.publishing()) return;
    if (this.publishForm.invalid) {
      this.publishForm.markAllAsTouched();
      return;
    }
    this.publishing.set(true);
    this.feedback.set(null);
    this.error.set(null);

    const v = this.publishForm.getRawValue();
    this.liveApi
      .publishRecording(session.id, {
        title: v.title.trim(),
        description: v.description.trim() || undefined,
        categoria: v.categoria,
        stakes: v.stakes,
        freePreview: v.freePreview,
        videoDate: v.videoDate,
        // esattamente i tag scelti: dal 16/09/2026 il backend non aggiunge
        // (né toglie) più niente, `live` compreso
        tags: this.selectedTags(),
        notify: v.notify,
      })
      .subscribe({
        next: () => {
          this.publishing.set(false);
          this.closePublish();
          this.feedback.set(
            v.notify
              ? `Pubblicata come lezione: "${v.title.trim()}". Avviso inviato.`
              : `Pubblicata come lezione: "${v.title.trim()}" (senza avvisi).`,
          );
          this.load();
        },
        error: (err: unknown) => {
          this.publishing.set(false);
          this.error.set(apiErrorMessage(err, 'Pubblicazione non riuscita.'));
        },
      });
  }
}
