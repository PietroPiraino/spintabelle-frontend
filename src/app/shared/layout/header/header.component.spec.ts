import { computed, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { User } from '../../../core/models/api.models';
import { AuthService } from '../../../core/services/auth.service';
import { SOCIAL_LINKS } from '../../../core/social-links';
import { HeaderComponent } from './header.component';

describe('HeaderComponent — il menu', () => {
  function monta(dentro: boolean) {
    const user = signal<User | null>(
      dentro ? { id: 'u1', email: 'x@bff.local', role: 'USER', verified: true } : null,
    );
    TestBed.configureTestingModule({
      imports: [HeaderComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            user,
            ready: signal(true),
            isAuthenticated: computed(() => user() !== null),
            isAdmin: signal(false),
            points: signal(0),
            displayName: signal('socio'),
            logout: () => of(null),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(HeaderComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const voci = () =>
      Array.from(el.querySelectorAll('.header__menu-link')).map((a) => a.textContent!.trim());
    return { fixture, el, voci };
  }

  afterEach(() => document.documentElement.classList.remove('is-menu'));

  it('«Le mie mani» solo a chi ha fatto l’accesso', () => {
    expect(monta(false).voci()).not.toContain('Le mie mani');
    TestBed.resetTestingModule();
    expect(monta(true).voci()).toContain('Le mie mani');
  });

  it('Studia apre con lezioni, allenamento e tabelle; Discord è un link esterno', () => {
    const { el, voci } = monta(false);
    expect(voci().slice(0, 3)).toEqual(['Lezioni', 'Allenamento', 'Tabelle']);
    const discord = el.querySelector<HTMLAnchorElement>(`a[href="${SOCIAL_LINKS.discord}"]`)!;
    expect(discord.target).toBe('_blank');
    expect(discord.rel).toContain('noopener');
  });

  it('⚠️ col pannello aperto la pagina dietro è ferma, e chiudendo si sblocca', () => {
    const { fixture, el } = monta(false);
    const burger = el.querySelector<HTMLButtonElement>('.header__burger')!;
    burger.click();
    fixture.detectChanges();
    expect(document.documentElement.classList).toContain('is-menu');
    burger.click();
    fixture.detectChanges();
    expect(document.documentElement.classList).not.toContain('is-menu');
  });
});
