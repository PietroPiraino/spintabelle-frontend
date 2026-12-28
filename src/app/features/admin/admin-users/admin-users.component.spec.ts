import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import {
  AdminUser,
  AdminUsersPage,
  AffiliazioneCompatta,
  Role,
} from '../../../core/models/api.models';
import { AdminUsersComponent } from './admin-users.component';

const API = environment.API_URL;

const utente = (over: Partial<AdminUser> = {}): AdminUser => ({
  id: 'u1',
  email: 'mario@bff.it',
  nickname: 'Mario',
  role: 'USER',
  verified: true,
  points: 1200,
  createdAt: '2026-01-10T10:00:00.000Z',
  ...over,
});

const pagina = (
  items: AdminUser[],
  sale: Record<string, AffiliazioneCompatta[]> = {},
): AdminUsersPage => ({
  items,
  total: items.length,
  page: 1,
  limit: 25,
  totalPages: 1,
  affiliazioniPerUtente: Object.fromEntries(
    items.map((u) => [u.id, sale[u.id] ?? []]),
  ),
});

describe('AdminUsersComponent', () => {
  let fixture: ComponentFixture<AdminUsersComponent>;
  let http: HttpTestingController;

  const testo = () => fixture.nativeElement.textContent as string;

  const stabilizza = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  /** Risponde alla GET dell'elenco e stabilizza. */
  const rispondi = async (p: AdminUsersPage) => {
    const req = http.expectOne((r) => r.url === `${API}/admin/users`);
    req.flush(p);
    await stabilizza();
  };

  /** Le cinque GET che l'apertura della modale lancia insieme. */
  /**
   * «Cosa vede adesso» parte con le altre e si rilegge dopo ogni modifica.
   * Le prove che non la guardano la consumano qui.
   */
  const consumaAccesso = () => {
    http.match((r) => r.url.endsWith('/accesso'));
  };

  const rispondiModale = async (id = 'u1', sale: unknown[] = []) => {
    for (const rotta of [
      'subscription-requests',
      'audit',
      'live-attendance',
      'lesson-views',
      'affiliations',
    ]) {
      http
        .expectOne((r) => r.url === `${API}/admin/users/${id}/${rotta}`)
        .flush([]);
    }
    http
      .expectOne((r) => r.url.startsWith(`${API}/admin/discounts`))
      .flush({ items: [], total: 0, page: 1, limit: 100, totalPages: 1 });
    // Le sale, per il recupero di un'affiliazione preesistente.
    http
      .expectOne((r) => r.url === `${API}/admin/affiliations/rooms`)
      .flush({ items: sale, total: sale.length, page: 1, limit: 100, totalPages: 1 });
    await stabilizza();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdminUsersComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(AdminUsersComponent);
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  afterEach(() => {
    document.documentElement.classList.remove('is-modale');
  });

  describe('la scheda «Abbonati»', () => {
    const riga = {
      id: 'u9',
      email: 'luca@bff.it',
      nickname: 'Luca',
      scadeIl: new Date(Date.now() + 3 * 86_400_000).toISOString(),
      abbonatoDal: null,
      ultimoAccesso: null,
      ultimaLive: null,
      lezioni30: 0,
    };

    it('⚠️ si apre dal link della Panoramica, già filtrata', async () => {
      fixture.componentRef.setInput('vista', 'abbonati');
      fixture.componentRef.setInput('entro', '7');
      await stabilizza();
      http.match((r) => r.url === `${API}/admin/users`);
      http
        .expectOne(`${API}/admin/users/abbonati`)
        .flush({ attivi: [riga], scaduti: [] });
      await stabilizza();
      expect(testo()).toContain('Luca');
      expect(
        fixture.nativeElement
          .querySelector('app-filtro [aria-checked="true"]')
          ?.textContent.trim(),
      ).toContain('Scadono entro 7 giorni');
    });

    it('⚠️ «Gestisci» apre la scheda completa anche se l’iscritto non è nella pagina dell’elenco', async () => {
      await rispondi(pagina([utente()]));
      fixture.componentRef.setInput('vista', 'abbonati');
      await stabilizza();
      http
        .expectOne(`${API}/admin/users/abbonati`)
        .flush({ attivi: [riga], scaduti: [] });
      await stabilizza();
      (
        fixture.nativeElement.querySelector(
          '[aria-label="Gestisci Luca"]',
        ) as HTMLButtonElement
      ).click();
      const req = http.expectOne((r) => r.url === `${API}/admin/users`);
      expect(req.request.params.get('q')).toBe('luca@bff.it');
      req.flush(pagina([utente({ id: 'u9', email: 'luca@bff.it', nickname: 'Luca' })]));
      await stabilizza();
      await rispondiModale('u9');
      const d = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
      expect(d.matches(':modal')).toBe(true);
      expect(d.textContent).toContain('Gestisci Luca');
      // Chiudendo, le date si rileggono: possono essere cambiate da lì.
      (d.querySelector('.mo__chiudi') as HTMLButtonElement).click();
      await stabilizza();
      http
        .expectOne(`${API}/admin/users/abbonati`)
        .flush({ attivi: [riga], scaduti: [] });
    });
  });

  describe('la tabella', () => {
    it('elenca ogni ruolo nel filtro, i due nuovi compresi', async () => {
      await rispondi(pagina([utente()]));
      // ⚠️ Il difetto che questo test previene è MUTO: l'elenco dei ruoli era
      // un array letterale tipizzato `Role[]`, quindi allargare il tipo `Role`
      // lo lasciava valido — build verde, Karma verde — e la tendina mostrava
      // quattro voci su sei, cioè i ruoli nuovi non erano assegnabili da
      // nessuna parte del sito.
      const opzioni = [
        ...fixture.nativeElement.querySelectorAll('select option'),
      ].map((o: HTMLOptionElement) => o.value);
      for (const r of [
        'USER',
        'PESCE_ROSSO',
        'SQUALO',
        'STAKATO',
        'COACH',
        'ADMIN',
      ] as Role[]) {
        expect(opzioni).toContain(r);
      }
    });

    describe('la colonna Scadenza distingue TRE cose', () => {
      /**
       * ⚠️ Si legge la CELLA e non il testo di tutta la pagina: «Nessuna»
       * compare legittimamente anche nella colonna Sale, quindi un'asserzione
       * sul testo globale passerebbe (o fallirebbe) per il motivo sbagliato.
       * Ordine delle celle: Stato · Sale · Scadenza · Punti · Azioni.
       */
      const cellaScadenza = () =>
        (
          fixture.nativeElement.querySelectorAll('tbody tr td')[2] as HTMLElement
        ).textContent?.trim() ?? '';

      it('«Mai» per un ruolo che non scade', async () => {
        // ⚠️ Non una cella vuota: il vuoto si legge come «dato mancante» e
        // manda a cercare un guasto che non c'è.
        await rispondi(pagina([utente({ role: 'STAKATO' })]));
        expect(cellaScadenza()).toBe('Mai');
      });

      it('⚠️ per un account gratuito «Gratuito», mai «Mai»', async () => {
        await rispondi(pagina([utente({ role: 'USER' })]));
        expect(cellaScadenza()).toBe('Gratuito');
      });

      it('«Nessuna» per un tier a tempo che la scadenza non ce l’ha', async () => {
        await rispondi(pagina([utente({ role: 'SQUALO' })]));
        expect(cellaScadenza()).toBe('Nessuna');
      });

      it('la data quando c’è', async () => {
        await rispondi(
          pagina([
            utente({
              role: 'SQUALO',
              subscriptionExpiresAt: '2026-12-24T22:59:59.000Z',
            }),
          ]),
        );
        // Il nome del mese dipende dal locale registrato, che nel TestBed non
        // è quello dell'applicazione: si asserisce su ciò che il locale non
        // cambia.
        expect(cellaScadenza()).toContain('24');
        expect(cellaScadenza()).toContain('2026');
        expect(cellaScadenza()).not.toContain('Nessuna');
        expect(cellaScadenza()).not.toContain('Mai');
      });
    });

    describe('la colonna Sale', () => {
      it('dice «Nessuna» invece di restare vuota', async () => {
        await rispondi(pagina([utente()]));
        expect(testo()).toContain('Nessuna');
      });

      it('stampa sala e username dichiarato', async () => {
        await rispondi(
          pagina([utente()], {
            u1: [
              {
                roomId: 'r1',
                roomName: 'Sala Uno',
                roomUsername: 'FishKiller91',
                daVerificare: false,
              },
            ],
          }),
        );
        expect(testo()).toContain('Sala Uno');
        expect(testo()).toContain('FishKiller91');
      });

      it('marca come «da verificare» un username che nessuno ha ancora confermato', async () => {
        // ⚠️ Senza questa distinzione la cella mostrerebbe un nome non
        // controllato con lo stesso aspetto di uno approvato, e su questa
        // colonna la differenza è tutto il significato. Il segnale non può
        // essere il solo colore: c'è anche il testo per lo screen reader.
        await rispondi(
          pagina([utente()], {
            u1: [
              {
                roomId: 'r1',
                roomName: 'Sala Uno',
                roomUsername: 'FishKiller91',
                daVerificare: true,
              },
            ],
          }),
        );
        expect(
          fixture.nativeElement.querySelector('.admin-table__chip.is-attesa'),
        ).toBeTruthy();
        expect(testo()).toContain('da verificare');
      });
    });

    it('lo stato vuoto è un messaggio, non una tabella con la sola intestazione', async () => {
      await rispondi(pagina([]));
      expect(testo()).toContain('Nessun iscritto trovato');
    });
  });

  /**
   * ⚠️ Il comando di riga si cerca per NOME ACCESSIBILE e non per classe, ed è
   * una scelta contro la corrente: dal 07/09/2026 quel pulsante è solo-icona,
   * quindi `textContent` è vuoto e il vecchio `find` per testo schiantava con
   * un TypeError che non nomina la causa. La riparazione naturale sarebbe
   * `querySelector('.admin-ico')` — e da lì in poi nel repo non
   * resterebbe UNA SOLA riga che nomina l'etichetta del comando principale di
   * questa tabella. Cercandolo per `aria-label` il test resta una rete: se il
   * nome sparisce, il rosso torna.
   */
  const comandoRiga = (i = 0): HTMLButtonElement =>
    [...fixture.nativeElement.querySelectorAll('button')].filter(
      (b: HTMLButtonElement) =>
        b.getAttribute('aria-label')?.startsWith('Gestisci '),
    )[i] as HTMLButtonElement;

  describe('il comando di riga', () => {
    it('⚠️ è solo-icona, quindi il suo nome accessibile NOMINA la riga', async () => {
      // Prima erano 25 pulsanti che annunciavano tutti «Gestisci»: il difetto
      // c'era già, e togliendo la parola sarebbe diventato totale — `app-icon`
      // porta `aria-hidden` sull'host, quindi un bottone senza etichetta è
      // anonimo e basta. Nessun'altra spec del pannello admin guarda un nome
      // accessibile: questa è l'unica rete.
      await rispondi(
        pagina([
          utente(),
          utente({ id: 'u2', email: 'lucia@bff.it', nickname: 'Lucia' }),
        ]),
      );
      const a = comandoRiga(0).getAttribute('aria-label');
      const b = comandoRiga(1).getAttribute('aria-label');
      expect(a).toBe('Gestisci Mario');
      expect(b).toBe('Gestisci Lucia');
      // Il punto non è che l'etichetta esista: è che due righe si distinguano.
      expect(a).not.toBe(b);
      // E che non ci sia testo visibile a sostituirla.
      expect(comandoRiga(0).textContent?.trim()).toBe('');
    });

    it('dichiara che apre un dialog, non un menu', async () => {
      // ⚠️ I tre puntini in giro per il mondo aprono un MENU. Qui si apre una
      // scheda modale: senza `aria-haspopup="dialog"` la promessa dell'icona e
      // quello che succede davvero non coincidono.
      await rispondi(pagina([utente()]));
      expect(comandoRiga(0).getAttribute('aria-haspopup')).toBe('dialog');
    });

    it('senza nickname ripiega sull’email, mai su un nome vuoto', async () => {
      await rispondi(pagina([utente({ nickname: undefined })]));
      expect(comandoRiga(0).getAttribute('aria-label')).toBe(
        'Gestisci mario@bff.it',
      );
    });
  });

  describe('la modale', () => {
    const apri = async () => {
      comandoRiga().click();
      await rispondiModale();
    };

    describe('«Cosa vede adesso»', () => {
      const blocco = () =>
        (fixture.nativeElement.querySelector('.iu__accesso') as HTMLElement)
          .textContent!.replace(/\s+/g, ' ')
          .trim();
      const rispondiAccesso = async (corpo: unknown) => {
        http
          .expectOne((r) => r.url === `${API}/admin/users/u1/accesso`)
          .flush(corpo as object);
        await stabilizza();
      };

      beforeEach(async () => {
        await rispondi(pagina([utente()]));
        await apri();
      });

      it('sì, e fino a quando', async () => {
        await rispondiAccesso({
          vede: true,
          motivi: [],
          scadeIl: '2027-01-12T22:59:59.000Z',
        });
        expect(blocco()).toContain('Vede lezioni, documenti e live fino al 12 gennaio 2027');
      });

      it('no, con TUTTI i motivi', async () => {
        await rispondiAccesso({
          vede: false,
          motivi: [
            { tipo: 'SCADUTO', dal: '2026-12-01T10:00:00.000Z' },
            { tipo: 'CONDIZIONI' },
          ],
          scadeIl: null,
        });
        expect(blocco()).toContain('Adesso non vede i contenuti');
        expect(blocco()).toContain('scaduto il 1 dicembre 2026');
        expect(blocco()).toContain('Condizioni d’uso da accettare');
      });

      it('⚠️ il limite raggiunto è un avviso: l’accesso resta', async () => {
        await rispondiAccesso({
          vede: true,
          motivi: [
            {
              tipo: 'LIMITE',
              contenuto: 'LEZIONE',
              finoAl: '2026-12-28T09:30:00.000Z',
            },
          ],
          scadeIl: null,
        });
        expect(blocco()).toContain('Limite di lezioni nuove raggiunto');
        expect(blocco()).toContain('28 dicembre');
        expect(blocco()).not.toContain('Adesso non vede');
      });

      it('se la lettura non riesce non inventa una risposta', async () => {
        http
          .expectOne((r) => r.url === `${API}/admin/users/u1/accesso`)
          .flush('boom', { status: 500, statusText: 'Server Error' });
        await stabilizza();
        expect(blocco()).toContain('Non riesco a leggerlo');
      });
    });

    it('si apre come dialog modale sull’iscritto scelto', async () => {
      await rispondi(pagina([utente()]));
      await apri();
      const d = fixture.nativeElement.querySelector(
        'dialog',
      ) as HTMLDialogElement;
      expect(d.matches(':modal')).toBe(true);
      expect(testo()).toContain('mario@bff.it');
    });

    describe('concedere un abbonamento', () => {
      const fra = (giorni: number) => {
        const d = new Date();
        d.setDate(d.getDate() + giorni);
        return d;
      };
      const giorno = (d: Date) =>
        [d.getFullYear(), d.getMonth() + 1, d.getDate()]
          .map((n) => String(n).padStart(2, '0'))
          .join('-');
      const campo = <T extends HTMLElement = HTMLInputElement>(sel: string) =>
        fixture.nativeElement.querySelector(sel) as T;
      const concedi = () =>
        [...fixture.nativeElement.querySelectorAll('dialog button')].find(
          (b: HTMLButtonElement) => /^Conce(di|sso)$/.test(b.textContent!.trim()),
        ) as HTMLButtonElement;
      const scrivi = async (sel: string, v: string, ev = 'input') => {
        campo(sel).value = v;
        campo(sel).dispatchEvent(new Event(ev));
        await stabilizza();
      };
      const abbonato = (scadenza: Date) =>
        utente({ role: 'SQUALO', subscriptionExpiresAt: scadenza.toISOString() });
      const URL_CONCEDI = `${API}/admin/users/u1/grant-subscription`;

      it('⚠️ parte dalla scadenza ancora valida, non da oggi', async () => {
        await rispondi(pagina([abbonato(fra(17))]));
        await apri();
        expect(campo('#mod-concdata').value).toBe(giorno(fra(47)));
        expect(campo('#mod-concdata-aiuto').textContent).toContain('Oggi scade il');
      });

      it('con un abbonamento finito, o senza, parte da oggi', async () => {
        await rispondi(pagina([abbonato(fra(-2))]));
        await apri();
        expect(campo('#mod-concdata').value).toBe(giorno(fra(30)));
        expect(campo('#mod-concdata-aiuto').textContent).toContain(
          'Oggi non ha un abbonamento attivo',
        );
      });

      it('⚠️ una data che accorcia va confermata, e il server lo sa', async () => {
        await rispondi(pagina([abbonato(fra(17))]));
        await apri();
        await scrivi('#mod-concdata', giorno(fra(5)));
        expect(campo('#mod-concdata-aiuto').textContent).toContain('PRIMA');
        expect(concedi().disabled).toBe(true);
        const spunta = campo('input[formControlName="concediAccorcia"]');
        spunta.checked = true;
        spunta.dispatchEvent(new Event('change'));
        await stabilizza();
        concedi().click();
        const req = http.expectOne(URL_CONCEDI);
        expect(req.request.body.confermaAccorciamento).toBe(true);
        req.flush(abbonato(fra(5)));
      });

      it('⚠️ l’esito sta DENTRO la scheda e dopo il pulsante si spegne', async () => {
        await rispondi(pagina([utente()]));
        await apri();
        await scrivi('#mod-conc-metodo', 'contanti', 'change');
        await scrivi('#mod-conc-imp', '79');
        await scrivi('#mod-conc-inc', 'PIETRO', 'change');
        concedi().click();
        const req = http.expectOne(URL_CONCEDI);
        expect('confermaAccorciamento' in req.request.body).toBe(false);
        req.flush(abbonato(fra(30)));
        await stabilizza();
        const bande = fixture.nativeElement.querySelectorAll('.form-feedback');
        expect(bande.length).toBe(1);
        expect(bande[0].closest('.mo__esito')).not.toBeNull();
        expect(bande[0].textContent).toContain('concesso a mario@bff.it');
        expect(concedi().disabled).toBe(true);
        expect(concedi().textContent).toContain('Concesso');
        concedi().click();
        http.expectNone(URL_CONCEDI);
        // Cambiando la data è un'altra concessione: il pulsante torna.
        await scrivi('#mod-concdata', giorno(fra(60)));
        expect(concedi().disabled).toBe(false);
      });

      it('anche il rifiuto si legge dentro la scheda', async () => {
        await rispondi(pagina([utente()]));
        await apri();
        concedi().click();
        http
          .expectOne(URL_CONCEDI)
          .flush({ message: 'Hai già concesso' }, { status: 409, statusText: 'x' });
        await stabilizza();
        expect(
          campo('dialog .mo__esito .form-feedback.is-error').textContent,
        ).toContain('Hai già concesso');
      });
    });

    it('Pesce Rosso e Squalo non sono assegnabili dalla tendina del ruolo', async () => {
      // ⚠️ Il server risponde 400 rimandando a «Concedi abbonamento»: questa
      // scrittura non chiede una data e produrrebbe un abbonamento senza
      // scadenza — l'anomalia che la tab Statistiche esiste per segnalare. Il
      // pannello lo dice PRIMA, invece di lasciarlo spiegare a un errore.
      await rispondi(pagina([utente()]));
      await apri();
      const select = fixture.nativeElement.querySelector(
        '#mod-ruolo',
      ) as HTMLSelectElement;
      const spente = [...select.options]
        .filter((o) => o.disabled)
        .map((o) => o.value);
      expect(spente).toContain('PESCE_ROSSO');
      expect(spente).toContain('SQUALO');
      expect(spente).not.toContain('STAKATO');
      expect(spente).not.toContain('COACH');
    });

    it('⚠️ la riga «Variazione + Motivo + Applica»: campi e pulsante sul FONDO, l’aiuto su una riga sua', async () => {
      // Storia in due atti, entrambi trovati dall'owner in produzione. Il
      // 16/09/2026 l'aiuto «Lo legge l'utente nel suo account…» stava DENTRO la
      // cella del motivo: quella cella era più alta e, con la riga allineata al
      // fondo, il campo saliva di una riga. Il rimedio — allineare la riga in
      // ALTO — ha spostato il difetto: il 19/09 «Applica», che non ha etichetta,
      // stava all'altezza delle etichette invece che dei campi. La forma buona
      // è l'aiuto FUORI dalla cella, ultimo figlio della riga a piena
      // larghezza: le celle restano alte uguali e la base `flex-end` basta. Si
      // MISURA, perché un allineamento sbagliato non fallisce niente.
      await rispondi(pagina([utente()]));
      await apri();
      const motivo = fixture.nativeElement.querySelector(
        '#mod-motivo',
      ) as HTMLElement;
      // ⚠️ La sezione Punti è chiusa: a `<details>` chiuso ogni rettangolo
      // misura zero e le asserzioni passerebbero a vuoto.
      (motivo.closest('details') as HTMLDetailsElement).open = true;
      // La finestra di Karma è stretta e la riga andrebbe a capo: si allarga la
      // scatola della modale, così le celle stanno davvero in una riga.
      const box = document.querySelector('.mo__box') as HTMLElement;
      box.style.width = '1400px';
      box.style.maxWidth = 'none';
      await stabilizza();

      const riga = motivo.closest('.admin-panel__row') as HTMLElement;
      const r = (el: Element) => el.getBoundingClientRect();
      expect(riga.classList).not.toContain('admin-panel__row--in-alto');
      // Chrome 158 serializza `flex-end` come `flow-end`.
      expect(getComputedStyle(riga).alignItems).toMatch(/^(flex|flow)-end$/);

      const applica = [...riga.querySelectorAll('button')].find((b) =>
        b.textContent?.includes('Applica'),
      ) as HTMLButtonElement;
      expect(Math.abs(r(applica).bottom - r(motivo).bottom))
        .withContext('«Applica» al fondo del campo, non delle etichette')
        .toBeLessThan(1);
      const delta = riga.querySelector('#mod-delta') as HTMLElement;
      expect(Math.abs(r(delta).top - r(motivo).top))
        .withContext('i due campi sulla stessa riga')
        .toBeLessThan(1);

      const aiuto = riga.querySelector('#mod-motivo-aiuto') as HTMLElement;
      expect(r(aiuto).top)
        .withContext('l’aiuto pende SOTTO il campo')
        .toBeGreaterThan(r(motivo).bottom);
      expect(Math.abs(r(aiuto).left - r(riga).left))
        .withContext('e prende la riga intera, non la colonna del motivo')
        .toBeLessThan(1);
      expect(Math.abs(r(aiuto).right - r(riga).right)).toBeLessThan(1);
      expect(motivo.getAttribute('aria-describedby')).toBe('mod-motivo-aiuto');
    });

    it('digitare sporca il form: Escape chiede conferma invece di buttare via', async () => {
      // ⚠️ È la trappola che questo lotto ha dovuto evitare due volte: un
      // `computed()` costruito su `FormControl.value` non si ricalcola mai
      // (un FormGroup non è un signal), quindi `sporco` resterebbe falso per
      // sempre e la conferma non comparirebbe MAI. Il test digita davvero.
      await rispondi(pagina([utente()]));
      await apri();

      const motivo = fixture.nativeElement.querySelector(
        '#mod-motivo',
      ) as HTMLInputElement;
      motivo.value = 'bonus di benvenuto';
      motivo.dispatchEvent(new Event('input'));
      await stabilizza();

      const d = fixture.nativeElement.querySelector(
        'dialog',
      ) as HTMLDialogElement;
      const ev = new Event('cancel', { cancelable: true });
      d.dispatchEvent(ev);
      await stabilizza();

      expect(ev.defaultPrevented).toBe(true);
      expect(testo()).toContain('modifiche non salvate');
    });

    it('sul proprio account i comandi che modificano sono spenti', async () => {
      // `isSelf` non nasconde più i comandi: la modale si apre e dice perché
      // sono spenti. Un comando che sparisce fa cercare dove sia finito.
      const auth = TestBed.inject(
        (await import('../../../core/services/auth.service')).AuthService,
      );
      (auth as unknown as { user: { set: (v: unknown) => void } }).user.set({
        id: 'u1',
        email: 'mario@bff.it',
        role: 'ADMIN',
      });
      await rispondi(pagina([utente({ role: 'ADMIN' })]));
      await apri();
      expect(testo()).toContain('Questo è il tuo account');
      const elimina = [
        ...fixture.nativeElement.querySelectorAll('button'),
      ].find((b: HTMLButtonElement) =>
        b.textContent?.includes('Elimina definitivamente'),
      ) as HTMLButtonElement;
      expect(elimina.disabled).toBe(true);
    });

    describe("recupero di un'affiliazione preesistente", () => {
      const sala = (over: Record<string, unknown> = {}) => ({
        id: 'r1',
        name: 'Sala Uno',
        slug: 'sala-uno',
        ordine: 100,
        active: true,
        identifierLabel: 'Username di login',
        identifierMinLen: 3,
        identifierMaxLen: 40,
        identifierFormat: 'LIBERO',
        identifierCaseSensitive: false,
        richiedeSecondoId: false,
        consenteAccountEsistenti: false,
        affiliateUrlTemplate: 'https://esempio.it',
        supportaCodice: false,
        ...over,
      });

      const apriConSale = async (sale: unknown[]) => {
        comandoRiga().click();
        await rispondiModale('u1', sale);
      };

      it('offre anche le sale NON in vetrina, dicendolo', async () => {
        // ⚠️ `active` governa l'emissione di un link affiliato, e qui non se ne
        // emette nessuno: una sala tolta dalla vetrina può avere giocatori
        // storici da registrare. Ma va detto quale lo è, o si sceglie alla
        // cieca.
        await rispondi(pagina([utente()]));
        await apriConSale([sala({ active: false })]);
        const opzioni = [
          ...fixture.nativeElement.querySelectorAll('#aff-sala option'),
        ].map((o: HTMLOptionElement) => o.textContent?.trim());
        expect(opzioni.some((t) => t?.includes('non in vetrina'))).toBe(true);
      });

      it('⚠️ dichiara che le due dichiarazioni dell’utente NON sono state date', async () => {
        // È il vincolo GDPR della funzione, e l'unico posto in cui chi la usa lo
        // può leggere. Senza questa riga il pannello lascerebbe credere che la
        // pratica sia equivalente a una aperta dall'iscritto.
        await rispondi(pagina([utente()]));
        await apriConSale([sala()]);
        expect(testo()).toContain('non ha accettato i termini');
        expect(testo()).toContain('Non parte alcuna email');
      });

      it('manda username e sala, e NON manda dichiarazioni', async () => {
        await rispondi(pagina([utente()]));
        await apriConSale([sala()]);

        const sel = fixture.nativeElement.querySelector(
          '#aff-sala',
        ) as HTMLSelectElement;
        sel.value = 'r1';
        sel.dispatchEvent(new Event('change'));
        const inp = fixture.nativeElement.querySelector(
          '#aff-user',
        ) as HTMLInputElement;
        inp.value = 'FishKiller91';
        inp.dispatchEvent(new Event('input'));
        await stabilizza();

        (
          [...fixture.nativeElement.querySelectorAll('button')].find(
            (b: HTMLButtonElement) =>
              b.textContent?.includes('Registra affiliazione'),
          ) as HTMLButtonElement
        ).click();

        const req = http.expectOne(
          (r) => r.url === `${API}/admin/affiliations/manuale`,
        );
        const body = req.request.body as Record<string, unknown>;
        expect(body['roomId']).toBe('r1');
        expect(body['roomUsername']).toBe('FishKiller91');
        // ⚠️ Nessuna dichiarazione nel corpo: il server le rifiuterebbe, ma il
        // client non deve nemmeno provarci — è il punto in cui un domani
        // qualcuno le aggiungerebbe «per far passare la validazione».
        expect(body['dichiaraProprieta']).toBeUndefined();
        expect(body['accettaTermini']).toBeUndefined();
        req.flush({
          id: 'a1',
          roomId: 'r1',
          roomName: 'Sala Uno',
          roomAttiva: true,
          refCode: 'AFF-ABCD2345',
          status: 'APPROVATO',
          statusLabel: 'Tracciato',
          roomUsername: 'FishKiller91',
          origine: 'ADMIN',
          accountEsistente: true,
          dichiaraProprieta: false,
          accettaTermini: false,
          riaperture: 0,
          userId: 'u1',
          userEmail: 'mario@bff.it',
        });
        await stabilizza();

        // Compare subito nell'elenco, marcata per quello che è.
        expect(testo()).toContain('Registrata da te');
      });
    });

    describe('scaricare il fascicolo', () => {
      const URL_FASC = `${environment.API_URL}/admin/users/u1/fascicolo`;
      const premi = () =>
        (
          [...fixture.nativeElement.querySelectorAll('button')].find(
            (b: HTMLButtonElement) =>
              b.textContent?.includes('Scarica il fascicolo'),
          ) as HTMLButtonElement
        ).click();

      it('salva il PDF col nome della persona', async () => {
        await rispondi(pagina([utente()]));
        await apri();
        let nome = '';
        spyOn(HTMLAnchorElement.prototype, 'click').and.callFake(function (
          this: HTMLAnchorElement,
        ) {
          nome = this.download;
        });
        premi();
        http.expectOne(URL_FASC).flush(new Blob(['%PDF-']));
        await stabilizza();
        expect(nome).toMatch(/^fascicolo-[\w-]+-\d{4}-\d{2}-\d{2}\.pdf$/);
      });

      it('⚠️ se non riesce lo dice dentro la scheda', async () => {
        await rispondi(pagina([utente()]));
        await apri();
        premi();
        http
          .expectOne(URL_FASC)
          .flush(new Blob(['{}']), { status: 500, statusText: 'x' });
        // Il corpo dell'errore è un Blob: si legge in modo asincrono.
        for (let i = 0; i < 50; i += 1) {
          if (fixture.componentInstance['erroreFascicolo']()) break;
          await new Promise((r) => setTimeout(r, 10));
        }
        await stabilizza();
        expect(
          fixture.nativeElement.querySelector(
            'dialog .form-feedback.is-error[role="alert"]',
          )?.textContent,
        ).toContain('non è stato creato');
      });
    });

    describe('dare altre 10 lezioni', () => {
      const comando = () =>
        [...fixture.nativeElement.querySelectorAll('button')].find(
          (b: HTMLButtonElement) =>
            /Dai altre 10 lezioni/.test(b.textContent ?? ''),
        ) as HTMLButtonElement | undefined;
      const sezione = () =>
        comando()!.closest('details') as HTMLDetailsElement;
      const URL_LEZ = `${environment.API_URL}/admin/users/u1/lezioni-extra`;
      const fermo = {
        vede: true,
        motivi: [
          {
            tipo: 'LIMITE',
            contenuto: 'LEZIONE',
            finoAl: '2026-12-29T09:30:00.000Z',
          },
        ],
        scadeIl: null,
      };
      const leggiAccesso = async (corpo: unknown) => {
        http
          .expectOne((r) => r.url === `${API}/admin/users/u1/accesso`)
          .flush(corpo as object);
        await stabilizza();
      };

      it('chi è fermo trova la sezione aperta; dato lo sblocco, la scheda lo dice', async () => {
        await rispondi(pagina([utente()]));
        await apri();
        expect(sezione().open).toBe(false);
        await leggiAccesso(fermo);
        expect(sezione().open).toBe(true);
        expect(comando()!.disabled).toBe(true);

        fixture.componentInstance['form'].controls.motivoLezioni.setValue(
          ' recupera durante le feste ',
        );
        await stabilizza();
        comando()!.click();
        const req = http.expectOne(URL_LEZ);
        expect(req.request.body).toEqual({ motivo: 'recupera durante le feste' });
        req.flush({
          vede: true,
          motivi: [
            {
              tipo: 'LEZIONI_EXTRA',
              restanti: 10,
              finoAl: '2026-12-29T17:00:00.000Z',
            },
          ],
          scadeIl: null,
        });
        await stabilizza();
        expect(testo()).toContain('Ha ancora 10 lezioni in più, fino al 29 dicembre');
        expect(testo()).toContain('Date altre 10 lezioni');
        expect(testo()).not.toContain('Limite di lezioni nuove raggiunto');
        expect(comando()!.disabled).toBe(true);
      });

      it('⚠️ se non riesce lo dice nella scheda e il motivo resta scritto', async () => {
        await rispondi(pagina([utente()]));
        await apri();
        const campo =
          fixture.componentInstance['form'].controls.motivoLezioni;
        campo.setValue('prova');
        await stabilizza();
        comando()!.click();
        http
          .expectOne(URL_LEZ)
          .flush('x', { status: 500, statusText: 'Server Error' });
        await stabilizza();
        expect(sezione().querySelector('[role="alert"]')?.textContent).toContain(
          'non sono state date',
        );
        expect(campo.value).toBe('prova');
      });

      it('non compare per un coach né per chi è sospeso', async () => {
        await rispondi(
          pagina([utente({ contenutiSospesiAt: '2026-12-24T10:00:00.000Z' })]),
        );
        await apri();
        expect(comando()).toBeUndefined();
        const c = fixture.componentInstance;
        expect(c['haLimite'](utente({ role: 'COACH' }))).toBe(false);
        expect(c['haLimite'](utente({ role: 'STAKATO' }))).toBe(true);
      });
    });

    describe('sospendere l’accesso ai contenuti', () => {
      const comando = () =>
        [...fixture.nativeElement.querySelectorAll('button')].find(
          (b: HTMLButtonElement) =>
            /(Sospendi|Riattiva) l'accesso/.test(b.textContent ?? ''),
        ) as HTMLButtonElement;
      const URL_SOSP = `${environment.API_URL}/admin/users/u1/sospensione`;

      it('chiede un motivo, e dopo lo stato si vede in tabella e nella scheda', async () => {
        await rispondi(pagina([utente()]));
        await apri();
        expect(comando().disabled).toBe(true);

        fixture.componentInstance['form'].controls.motivoSospensione.setValue(
          'Ha aperto 104 lezioni in quattro giorni',
        );
        await stabilizza();
        comando().click();
        const req = http.expectOne(URL_SOSP);
        expect(req.request.body).toEqual({
          sospeso: true,
          motivo: 'Ha aperto 104 lezioni in quattro giorni',
        });
        req.flush(utente({ contenutiSospesiAt: '2026-12-24T10:00:00.000Z' }));
        await stabilizza();

        expect(
          fixture.nativeElement.querySelector('tbody .admin-stato')?.textContent,
        ).toContain('Sospeso');
        expect(comando().textContent).toContain('Riattiva');
      });

      it('⚠️ se non riesce lo dice dentro la scheda, non dietro il fondale', async () => {
        await rispondi(pagina([utente()]));
        await apri();
        fixture.componentInstance['form'].controls.motivoSospensione.setValue(
          'prova',
        );
        await stabilizza();
        comando().click();
        http
          .expectOne(URL_SOSP)
          .flush('x', { status: 500, statusText: 'Server Error' });
        await stabilizza();
        const errore = fixture.nativeElement.querySelector(
          'dialog .form-feedback.is-error[role="alert"]',
        );
        expect(errore?.textContent).toContain('non è riuscita');
      });
    });

    it('si chiude da sola se l’iscritto sparisce dall’elenco', async () => {
      // ⚠️ È il caso «Elimina»: la modale resterebbe aperta su un account che
      // non esiste più, e ogni suo comando risponderebbe 404.
      await rispondi(pagina([utente()]));
      await apri();
      expect(fixture.nativeElement.querySelector('dialog')).toBeTruthy();

      fixture.componentInstance['page'].set(pagina([]));
      await stabilizza();

      expect(fixture.nativeElement.querySelector('dialog')).toBeNull();
      expect(document.documentElement.classList.contains('is-modale')).toBe(
        false,
      );
    });
  });

  afterEach(() => {
    consumaAccesso();
    http.verify();
  });
});
