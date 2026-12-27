import { provideZonelessChangeDetection } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { CONDIZIONI_VERSIONE } from '../../../core/condizioni.constants';
import { AuthService } from '../../../core/services/auth.service';
import { RegisterComponent } from './register.component';

describe('RegisterComponent — la destinazione dopo il primo accesso', () => {
  let fixture: ComponentFixture<RegisterComponent>;
  let el: HTMLElement;

  beforeEach(async () => {
    inviati = [];
    rimandati = [];
    risposta = () => of({ emailSent: true });
    await TestBed.configureTestingModule({
      imports: [RegisterComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            register: (p: unknown) => (inviati.push(p), risposta()),
            resendVerification: (e: string) => (rimandati.push(e), of({})),
          },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(RegisterComponent);
    el = fixture.nativeElement as HTMLElement;
  });

  let inviati: unknown[] = [];
  let rimandati: string[] = [];
  let risposta: () => Observable<unknown>;

  const casella = (nome: string) =>
    el.querySelector<HTMLInputElement>(`input[formControlName="${nome}"]`)!;
  function spunta(nome: string): void {
    casella(nome).checked = true;
    casella(nome).dispatchEvent(new Event('change'));
  }

  async function registra(conCondizioni = true): Promise<void> {
    const scrivi = (id: string, v: string) => {
      const i = el.querySelector<HTMLInputElement>(`#${id}`)!;
      i.value = v;
      i.dispatchEvent(new Event('input'));
    };
    scrivi('nickname', 'NuovoSocio');
    scrivi('email', 'nuovo@bff.local');
    scrivi('password', 'password123');
    scrivi('confirm', 'password123');
    spunta('privacy');
    if (conCondizioni) spunta('condizioni');
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    await fixture.whenStable();
  }

  /** Il pulsante della schermata «Controlla la posta». */
  const vaiAllAccesso = () => el.querySelector<HTMLAnchorElement>('a.btn--primary');

  it('⚠️ arrivando dai premi, «Vai all’accesso» riporta ai premi e lo dice', async () => {
    fixture.componentRef.setInput('redirect', '/awards');
    fixture.detectChanges();
    expect(el.textContent).toContain('3 Max Hyper Awards');
    await registra();
    expect(el.textContent).toContain('ti riportiamo alla pagina dei premi');
    expect(vaiAllAccesso()?.getAttribute('href')).toBe('/login?redirect=%2Fawards');
  });

  it('senza destinazione il testo e i link restano quelli di sempre', async () => {
    fixture.detectChanges();
    expect(el.textContent).toContain('È gratis');
    const accedi = el.querySelector<HTMLAnchorElement>(
      '.auth-card__footer a[href^="/login"]',
    );
    expect(accedi?.getAttribute('href')).toBe('/login');
    await registra();
    expect(vaiAllAccesso()?.getAttribute('href')).toBe('/login');
    expect('dove' in (inviati[0] as object)).toBe(false);
  });

  it('la pagina di partenza va al server, e il pulsante la nomina', async () => {
    fixture.componentRef.setInput('redirect', '/abbonati');
    fixture.detectChanges();
    await registra();
    expect(inviati).toEqual([jasmine.objectContaining({ dove: '/abbonati' })]);
    expect(vaiAllAccesso()?.getAttribute('href')).toBe('/login?redirect=%2Fabbonati');
  });

  it('⚠️ una pagina fuori elenco non si manda al server', async () => {
    fixture.componentRef.setInput('redirect', '/account');
    fixture.detectChanges();
    await registra();
    expect('dove' in (inviati[0] as object)).toBe(false);
  });

  it('⚠️ le condizioni d’uso: mai spuntate in partenza, obbligatorie, e parte la versione letta', async () => {
    fixture.detectChanges();
    expect(casella('condizioni').checked).toBe(false);
    await registra(false);
    expect(inviati.length).toBe(0);
    expect(el.textContent).toContain('Devi accettare le condizioni');

    await registra();
    expect(inviati).toEqual([
      jasmine.objectContaining({ condizioniVersione: CONDIZIONI_VERSIONE }),
    ]);
  });

  it('una destinazione ostile non arriva al link dell’accesso', async () => {
    fixture.componentRef.setInput('redirect', '//evil.it/x');
    fixture.detectChanges();
    await registra();
    expect(vaiAllAccesso()?.getAttribute('href')).toBe('/login');
  });

  // ── Errori e ripensamenti ────────────────────────────────────────────────

  const rifiuta = (status: number, error: unknown) =>
    (risposta = () => throwError(() => new HttpErrorResponse({ status, error })));
  const pulsante = (testo: string) =>
    [...el.querySelectorAll('button')].find((b) => b.textContent?.includes(testo))!;
  const clicca = async (testo: string) => {
    pulsante(testo).click();
    fixture.detectChanges();
    await fixture.whenStable();
  };

  it('⚠️ nickname occupato: l’errore sta sotto il campo, col cursore sopra', async () => {
    document.body.appendChild(el);
    fixture.detectChanges();
    rifiuta(409, { message: 'Questo nickname è già in uso.', campo: 'nickname' });
    await registra();
    const campo = el.querySelector('#nickname')!;
    expect(campo.closest('.field')!.textContent).toContain('già in uso');
    expect(document.activeElement).toBe(campo);
    expect(el.querySelector('.form-feedback')).toBeNull();
    // Correggendo il campo l'errore se ne va e il modulo torna inviabile.
    risposta = () => of({ emailSent: true });
    await registra();
    expect(inviati.length).toBe(2);
    expect(el.textContent).toContain('Controlla la posta');
    el.remove();
  });

  it('⚠️ a registrazione riuscita si vede l’esito, non il fondo della pagina', async () => {
    document.body.appendChild(el);
    const cima = spyOn(window, 'scrollTo');
    fixture.detectChanges();
    await registra();
    expect(cima).toHaveBeenCalled();
    expect(document.activeElement?.textContent).toContain('Controlla la posta');
    el.remove();
  });

  it('un guasto generico: frase italiana accanto al pulsante', async () => {
    fixture.detectChanges();
    rifiuta(500, { message: 'Internal server error' });
    await registra();
    const banda = el.querySelector('form .form-feedback')!;
    expect(banda.textContent).toContain('Non siamo riusciti a creare l’account');
    expect(banda.nextElementSibling?.getAttribute('type')).toBe('submit');
  });

  it('⚠️ account creato ma email non partita: lo dice e la rimanda', async () => {
    fixture.detectChanges();
    risposta = () => of({ emailSent: false });
    await registra();
    expect(el.textContent).toContain('Account creato');
    expect(el.textContent).toMatch(/non è\s+partita/);
    await clicca('Rimanda il link');
    expect(rimandati).toEqual(['nuovo@bff.local']);
    expect(el.textContent).toContain('Link rimandato');
    expect(el.textContent).toContain('Controlla la posta');
  });

  it('⚠️ «Email sbagliata»: torna al modulo compilato e dice al server da dove spostare', async () => {
    fixture.detectChanges();
    await registra();
    expect(el.textContent).toContain('spam');
    await clicca('Email sbagliata');
    const email = el.querySelector<HTMLInputElement>('#email')!;
    expect(email.value).toBe('nuovo@bff.local');
    email.value = 'giusta@bff.local';
    email.dispatchEvent(new Event('input'));
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    await fixture.whenStable();
    expect(inviati[1]).toEqual(
      jasmine.objectContaining({
        email: 'giusta@bff.local',
        emailPrecedente: 'nuovo@bff.local',
      }),
    );
  });

  it('una registrazione normale non manda l’email precedente', async () => {
    fixture.detectChanges();
    await registra();
    expect(Object.keys(inviati[0] as object)).not.toContain('emailPrecedente');
  });
});
