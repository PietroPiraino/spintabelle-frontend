import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { apiErrorMessage } from '../../../core/utils/http-error';
import { paginaDiProvenienza } from '../../../core/utils/ritorno';
import { safeRedirect } from '../../../core/utils/safe-redirect';

// `safeRedirect` vive in core/utils: la usano anche la registrazione e il
// guestGuard. Ri-esportata qui perché la spec del login la importa da qui.
export { safeRedirect };

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './login.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoginComponent {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  /** Destinazione post-login (query param impostato dall'authGuard) */
  readonly redirect = input<string>();

  /** Chi apre «Accedi» dal menu torna alla pagina su cui era. */
  private readonly provenienza = paginaDiProvenienza();

  // ⚠️ mai `this.redirect()` grezzo: vedi `safeRedirect`
  private readonly destinazione = computed(() =>
    safeRedirect(this.redirect() ?? this.provenienza),
  );

  /**
   * La destinazione passa anche alla registrazione: chi non ha un account e
   * arriva qui da `/awards` deve poterci tornare dopo la conferma dell'email.
   * Vuota (nessun parametro) quando si tornerebbe comunque in home.
   */
  protected readonly queryRegistrazione = computed((): Record<string, string> => {
    const dove = this.destinazione();
    return dove === '/' ? {} : { redirect: dove };
  });

  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly showResend = signal(false);

  // L'accesso accetta email O nome utente nello stesso campo: niente validatore
  // email (un nickname valido non lo passerebbe), solo lunghezza minima.
  protected readonly form = this.fb.nonNullable.group({
    identifier: ['', [Validators.required, Validators.minLength(3)]],
    password: ['', [Validators.required, Validators.minLength(8)]],
  });

  protected submit(): void {
    if (this.form.invalid || this.loading()) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    this.showResend.set(false);

    const { identifier, password } = this.form.getRawValue();
    this.auth.login(identifier, password).subscribe({
      next: () => void this.router.navigateByUrl(this.destinazione()),
      error: (err: unknown) => {
        this.loading.set(false);
        const message = apiErrorMessage(err, 'Accesso non riuscito. Riprova.');
        this.error.set(message);
        // Account non verificato → offri il reinvio del link
        this.showResend.set(message.toLowerCase().includes('non verificata'));
      },
    });
  }
}
