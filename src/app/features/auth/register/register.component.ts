import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CONDIZIONI_VERSIONE } from '../../../core/condizioni.constants';
import { AuthService } from '../../../core/services/auth.service';
import { apiErrorMessage } from '../../../core/utils/http-error';
import {
  destinazioneAmmessa,
  invitoDestinazione,
} from '../../../core/utils/destinazioni';
import { paginaDiProvenienza } from '../../../core/utils/ritorno';
import { safeRedirect } from '../../../core/utils/safe-redirect';

function passwordsMatch(group: AbstractControl): ValidationErrors | null {
  const password = group.get('password')?.value as string;
  const confirm = group.get('confirm')?.value as string;
  return password && confirm && password !== confirm
    ? { passwordsMismatch: true }
    : null;
}

@Component({
  selector: 'app-register',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './register.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RegisterComponent {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /**
   * Dove portare la persona dopo il primo accesso (`?redirect=`, per esempio
   * da `/awards`), oppure la pagina da cui si è aperto «Registrati» nel menu.
   * Va anche nel link di conferma, che si apre spesso in un altro browser.
   * Ripulita con `safeRedirect` come nel login.
   */
  readonly redirect = input<string>();
  private readonly provenienza = paginaDiProvenienza();

  protected readonly destinazione = computed(() =>
    safeRedirect(this.redirect() ?? this.provenienza),
  );
  /** Ciò che si manda al server: solo una delle pagine in elenco. */
  private readonly dove = computed(
    () => destinazioneAmmessa(this.destinazione()) ?? undefined,
  );
  protected readonly invito = computed(() => {
    const dove = this.dove();
    return dove ? invitoDestinazione(dove) : "Vai all'accesso";
  });

  /** Si arriva dalla pagina dei premi: i testi lo dicono. */
  protected readonly perPremi = computed(() =>
    this.destinazione().startsWith('/awards'),
  );

  /** Il `redirect` da passare all'accesso; vuoto se si torna in home. */
  protected readonly queryAccesso = computed((): Record<string, string> => {
    const dove = this.destinazione();
    return dove === '/' ? {} : { redirect: dove };
  });

  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);

  /** L'account creato: a chi è andato il link, e se è partito davvero. */
  protected readonly creato = signal<{ email: string; inviata: boolean } | null>(
    null,
  );
  /** «Email sbagliata? Correggila»: l'indirizzo da cui spostare l'account. */
  private emailDaCorreggere: string | null = null;

  protected readonly rimandando = signal(false);
  protected readonly esitoRimando = signal<{ ok: boolean; testo: string } | null>(
    null,
  );

  protected readonly form = this.fb.nonNullable.group(
    {
      nickname: [
        '',
        [
          Validators.required,
          Validators.minLength(3),
          Validators.maxLength(24),
          Validators.pattern(/^[a-zA-Z0-9_.-]+$/),
        ],
      ],
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required, Validators.minLength(8)]],
      confirm: ['', [Validators.required]],
      privacy: [false, [Validators.requiredTrue]],
      condizioni: [false, [Validators.requiredTrue]],
    },
    { validators: passwordsMatch },
  );

  /** Il messaggio che il server ha dato su questo campo (nickname, email). */
  protected delServer(campo: 'nickname' | 'email'): string | null {
    return (this.form.controls[campo].getError('server') as string) ?? null;
  }

  protected submit(): void {
    if (this.loading()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.vaiAlPrimoErrore();
      return;
    }
    this.loading.set(true);
    this.error.set(null);

    const { email, nickname, password } = this.form.getRawValue();
    const prima = this.emailDaCorreggere;
    this.auth
      .register({
        email,
        nickname,
        password,
        condizioniVersione: CONDIZIONI_VERSIONE,
        ...(prima && prima.toLowerCase() !== email.toLowerCase()
          ? { emailPrecedente: prima }
          : {}),
        ...(this.dove() ? { dove: this.dove() } : {}),
      })
      .subscribe({
        next: (res) => {
          this.loading.set(false);
          this.emailDaCorreggere = null;
          this.esitoRimando.set(null);
          this.creato.set({ email, inviata: res.emailSent !== false });
          this.mostraEsito();
        },
        error: (err: unknown) => {
          this.loading.set(false);
          this.mostraErrore(err);
        },
      });
  }

  /**
   * Il modulo è lungo e la scheda che lo sostituisce è corta: chi ha premuto il
   * pulsante in fondo si ritroverebbe a guardare il footer, senza sapere se
   * l'account c'è.
   */
  private mostraEsito(): void {
    afterNextRender(
      () => {
        window.scrollTo({ top: 0 });
        this.host.nativeElement
          .querySelector<HTMLElement>('h1')
          ?.focus({ preventScroll: true });
      },
      { injector: this.injector },
    );
  }

  /** Rimanda il link senza cambiare pagina né riscrivere l'indirizzo. */
  protected rimanda(email: string): void {
    if (this.rimandando()) return;
    this.rimandando.set(true);
    this.esitoRimando.set(null);
    this.auth.resendVerification(email, this.dove()).subscribe({
      next: () => {
        this.rimandando.set(false);
        this.creato.set({ email, inviata: true });
        this.esitoRimando.set({ ok: true, testo: 'Link rimandato.' });
      },
      error: (err: unknown) => {
        this.rimandando.set(false);
        this.esitoRimando.set({
          ok: false,
          testo: apiErrorMessage(
            err,
            'Non riusciamo a mandare l’email. Riprova fra qualche minuto.',
          ),
        });
      },
    });
  }

  /** Torna al modulo già compilato, col cursore sull'indirizzo da correggere. */
  protected correggi(email: string): void {
    this.emailDaCorreggere = email;
    this.error.set(null);
    this.creato.set(null);
    this.vaiAlCampo('email');
  }

  /**
   * L'errore del server va sotto il SUO campo, col cursore sopra: in cima alla
   * scheda, su un telefono, resta fuori dallo schermo di chi ha appena premuto
   * il pulsante in fondo.
   */
  private mostraErrore(err: unknown): void {
    const messaggio = apiErrorMessage(
      err,
      'Non siamo riusciti a creare l’account. Riprova fra poco.',
    );
    const campo: unknown =
      err instanceof HttpErrorResponse ? err.error?.campo : null;
    if (campo === 'nickname' || campo === 'email') {
      const c = this.form.controls[campo];
      // Se ne va da solo appena si modifica il campo: la validazione riparte.
      c.setErrors({ server: messaggio });
      c.markAsTouched();
      this.vaiAlCampo(campo);
      return;
    }
    this.error.set(messaggio);
  }

  private vaiAlPrimoErrore(): void {
    const nomi = Object.keys(this.form.controls) as (keyof typeof this.form.controls)[];
    const primo = nomi.find((n) => this.form.controls[n].invalid) ?? 'confirm';
    this.vaiAlCampo(primo);
  }

  private vaiAlCampo(nome: string): void {
    afterNextRender(
      () =>
        this.host.nativeElement
          .querySelector<HTMLInputElement>(`[formControlName="${nome}"]`)
          ?.focus(),
      { injector: this.injector },
    );
  }
}
