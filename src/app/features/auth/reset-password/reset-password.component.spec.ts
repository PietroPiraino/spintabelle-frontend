import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { authInterceptor } from '../../../core/interceptors/auth.interceptor';
import { ResetPasswordComponent } from './reset-password.component';

/** Con l'interceptor VERO: era lui a buttare fuori chi aveva il link scaduto. */
describe('ResetPasswordComponent', () => {
  let fixture: ComponentFixture<ResetPasswordComponent>;
  let http: HttpTestingController;
  let naviga: jasmine.Spy;
  const testo = () =>
    (fixture.nativeElement.textContent as string).replace(/\s+/g, ' ');

  async function monta(token?: string) {
    await TestBed.configureTestingModule({
      imports: [ResetPasswordComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ResetPasswordComponent);
    http = TestBed.inject(HttpTestingController);
    naviga = spyOn(TestBed.inject(Router), 'navigate');
    if (token) fixture.componentRef.setInput('token', token);
    fixture.detectChanges();
    await fixture.whenStable();
  }

  async function invia(status: number, corpo: object) {
    for (const id of ['password', 'confirm']) {
      const i = fixture.nativeElement.querySelector(`#${id}`) as HTMLInputElement;
      i.value = 'nuova-password';
      i.dispatchEvent(new Event('input'));
    }
    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit'));
    http
      .expectOne(`${environment.API_URL}/auth/reset-password`)
      .flush(corpo, { status, statusText: 'x' });
    fixture.detectChanges();
    await fixture.whenStable();
  }

  afterEach(() => http.verify());

  it('⚠️ link scaduto: si resta qui, col messaggio e la strada per averne un altro', async () => {
    await monta('t');
    await invia(400, { message: 'scaduto', code: 'LINK_SCADUTO' });
    expect(testo()).toContain('Il link è scaduto');
    expect(
      fixture.nativeElement.querySelector('a[href="/password-dimenticata"]'),
    ).not.toBeNull();
    expect(naviga).not.toHaveBeenCalled();
  });

  it('⚠️ un 401 non prova a rinnovare la sessione e non manda all’accesso', async () => {
    await monta('t');
    await invia(401, { message: 'Token non valido o scaduto' });
    http.expectNone(`${environment.API_URL}/auth/refresh`);
    expect(naviga).not.toHaveBeenCalled();
    expect(testo()).toContain('Token non valido o scaduto');
  });

  it('senza token il modulo non compare: non servirebbe a niente', async () => {
    await monta();
    expect(testo()).toContain('Il link è scaduto');
    expect(fixture.nativeElement.querySelector('form')).toBeNull();
  });
});
