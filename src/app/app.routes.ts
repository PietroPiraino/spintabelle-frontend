import { Routes } from '@angular/router';
import { authGuard, guestGuard, roleGuard } from './core/guards/auth.guard';
import type { AdminConteggiMensiliComponent } from './features/admin/admin-conteggi-mensili/admin-conteggi-mensili.component';
import { adminTabCompatGuard } from './features/admin/admin-tab-compat.guard';
import { nodoSituazioneResolver } from './features/tables/situazioni/situazioni.resolver';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./features/landing/landing.component').then(
        (m) => m.LandingComponent,
      ),
    // ⚠️ Parola chiave PRIMA del marchio (16/08/2026). Prima era
    // "Best Fish Forever — Scuola di Poker Spin & Go": il marchio non è ancora
    // noto e occupava la posizione di testa, quella che pesa di più e che in
    // SERP si legge per prima. Chi cerca "scuola spin and go" non sa chi siamo:
    // deve vedere prima cosa trova, poi da chi.
    title: 'Scuola di poker Spin & Go e Twister — Best Fish Forever',
    data: {
      description:
        'La scuola italiana di poker dedicata a Spin & Go e Twister: lezioni video dei coach in italiano, tabelle GTO preflop, allenamento e lezioni dal vivo. Iscriversi è gratis.',
    },
  },
  {
    path: 'tabelle',
    loadComponent: () =>
      import('./features/tables/tables.component').then(
        (m) => m.TablesComponent,
      ),
    title: 'Tabelle e range preflop GTO per Spin & Go e Twister — Best Fish Forever',
    data: {
      description:
        'Tabelle e range preflop GTO per Spin & Go e Twister: apertura, push/fold e raise per ogni stack, posizione e formato (ante, asimmetrico).',
    },
  },
  {
    // Le 24 situazioni PUBBLICHE (`features/tables/situazioni/situazioni.catalogo.ts`):
    // una pagina statica per nodo, con la griglia GTO dentro. Il nodo lo carica
    // il RESOLVER prima del render (un import() nel componente sarebbe
    // hydration-unsafe: 169 celle diverse fra HTML statico e DOM del client).
    // Sorella di `tabelle` e non figlia: il visualizzatore vive nei query param
    // della rotta piatta, qui il segmento e' lo slug.
    path: 'tabelle/:slug',
    loadComponent: () =>
      import('./features/tables/situazioni/situazione.component').then(
        (m) => m.SituazioneComponent,
      ),
    resolve: { dati: nodoSituazioneResolver },
    title: 'Tabelle preflop — Best Fish Forever',
  },
  {
    // Pubblica di proposito: strumento gratuito ad alto valore (SEO/condivisione/conversione).
    path: 'simulatore-varianza',
    loadComponent: () =>
      import('./features/varianza/varianza.component').then(
        (m) => m.VarianzaComponent,
      ),
    title: 'Simulatore di varianza per Spin & Go e Twister — Best Fish Forever',
    data: {
      description:
        'Simulatore di varianza per il poker Spin & Go e Twister: migliaia di percorsi Monte Carlo per capire swing, downswing e bankroll. Gratis, senza registrazione.',
      // Card OG dedicata (public/og-varianza.png). Aiuta Google subito; per gli
      // scraper social puri diventa efficace solo con l'SSG (leggono l'HTML iniziale).
      ogImage: 'https://bestfishforever.it/og-varianza.png',
    },
  },
  {
    // ⚠️ Niente `authGuard`, come per `lezioni`: una rotta guardata NON e'
    // prerenderizzabile (il guard aspetta `ready$`, che in Node non emette mai)
    // e Cloudflare le servirebbe la shell CSR col canonical della home. Il gate
    // vive nel componente; i dati restano protetti dal backend.
    path: 'replayer',
    loadComponent: () =>
      import('./features/replayer/replayer.component').then(
        (m) => m.ReplayerComponent,
      ),
    title: 'Replayer delle mani di poker — Best Fish Forever',
    data: {
      description:
        'Rivedi una mano di poker azione per azione e condividila con un collegamento. Spin & Go, Twister, cash game e tornei: incolli il resoconto e il sito ricostruisce la mano.',
    },
  },
  {
    // ⚠️ PAGINA PUBBLICA di una singola mano: chi ha il collegamento la apre
    // senza account, ed e' meta' della funzione. Il `noindex` NON e' qui — lo
    // mettono `public/_headers` e il renderer di bordo (decisione D2).
    //
    // ⚠️ REGOLA TEMPORANEA in `public/_redirects` finche' non arriva la Pages
    // Function (fase 4). Quando arrivera', quella regola VA TOLTA: le regole di
    // `_redirects` sono valutate PRIMA delle Function, quindi lasciarla
    // spegnerebbe l'SSR di bordo lasciando la shell vuota. Non e' una cosa da
    // ricordarsi: `scripts/check-routes.mjs` fallisce il build se una rotta
    // servita dalla Function ha anche una regola qui.
    path: 'replayer/:publicId',
    loadComponent: () =>
      import('./features/replayer/hand-replay/hand-replay.component').then(
        (m) => m.HandReplayComponent,
      ),
    title: 'Mano di poker — Best Fish Forever',
    data: {
      description: 'Una mano di poker rivista azione per azione.',
      noindex: true,
    },
  },
  {
    // La libreria personale. ⚠️ Si chiama `/mie-mani` e NON `/replayer/libreria`:
    // quest'ultima finirebbe sotto l'`include` `/replayer/*` di
    // `public/_routes.json` (fase 4), quindi la Function all'edge chiederebbe
    // all'API una mano chiamata «libreria» e risponderebbe 404 alla libreria di
    // un utente collegato.
    path: 'mie-mani',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/replayer/my-hands/my-hands.component').then(
        (m) => m.MyHandsComponent,
      ),
    title: 'Le mie mani — Best Fish Forever',
    data: {
      description: 'La tua libreria di mani caricate.',
      noindex: true,
    },
  },
  {
    path: 'chi-siamo',
    loadComponent: () =>
      import('./features/about/about.component').then((m) => m.AboutComponent),
    title: 'Chi siamo — Best Fish Forever',
    data: {
      description:
        'Scopri Best Fish Forever: coach, metodo e community della scuola italiana di poker dedicata a Spin & Go e Twister.',
    },
  },
  {
    // ⚠️ IL PADRE NON HA PIÙ `authGuard`, e i due figli sì. Non è un
    // allentamento: una rotta guardata NON è prerenderizzabile (il guard
    // aspetta `ready$`, che in Node non emette mai → la rotta non si attiva e
    // la pagina non si stabilizza), quindi finché il guard stava qui
    // /allenamento riceveva la shell CSR col canonical della home e chi ci
    // arrivava dal menu vedeva soltanto un form di login.
    //
    // ⚠️ Togliendolo dal padre BISOGNA rimetterlo sui figli, o
    // `/allenamento/sessione` e `/allenamento/risultati` diventano
    // raggiungibili da chiunque — e `DrillResultsComponent` chiama tre
    // endpoint nel costruttore senza alcun gate: un anonimo aprirebbe una
    // pagina che spara tre 401 sopra degli scheletri vuoti.
    path: 'allenamento',
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./features/drills/drill-config/drill-config.component').then(
            (m) => m.DrillConfigComponent,
          ),
        title: 'Allenamento preflop per Spin & Go e Twister — Best Fish Forever',
        data: {
          // ⚠️ Senza `description` il listener SEO di app.config.ts ripiega su
          // quella della HOME: una pagina nuova nascerebbe con la descrizione
          // di un'altra, e nulla lo segnalerebbe.
          description:
            'Allenati sulle decisioni preflop di Spin & Go e Twister: una mano alla volta, con la frequenza di equilibrio e il costo in EV della tua scelta.',
        },
      },
      {
        path: 'sessione',
        canActivate: [authGuard],
        loadComponent: () =>
          import('./features/drills/drill-runner/drill-runner.component').then(
            (m) => m.DrillRunnerComponent,
          ),
        title: 'Allenamento in corso — Best Fish Forever',
      },
      {
        path: 'risultati',
        canActivate: [authGuard],
        loadComponent: () =>
          import('./features/drills/drill-results/drill-results.component').then(
            (m) => m.DrillResultsComponent,
          ),
        title: 'Risultati allenamento — Best Fish Forever',
      },
    ],
  },
  {
    // ⚠️ Niente `authGuard`, ed è una scelta necessaria, non una svista: una
    // rotta guardata NON è prerenderizzabile (il guard aspetta `ready$`, che in
    // Node non emette mai → la rotta non si attiva e il prerender non
    // stabilizza). Con il guard, Cloudflare serviva qui la shell CSR: 13 parole
    // con titolo e canonical DELLA HOME, e Search Console la scartava come
    // duplicato della homepage. Il gate è nel componente (ramo anonimo con
    // teaser + CTA) e i dati restano protetti dal backend, dove
    // `GET /lessons` è `@UseGuards(JwtAuthGuard)`. Stesso modello di /abbonati.
    path: 'lezioni',
    loadComponent: () =>
      import('./features/lessons/lessons.component').then(
        (m) => m.LessonsComponent,
      ),
    title: 'Lezioni di poker per Spin & Go e Twister — Best Fish Forever',
    data: {
      description:
        'Le lezioni video della scuola, in italiano: preflop, postflop e heads-up finale per Spin & Go e Twister. Una parte è aperta a tutti gli iscritti, la registrazione è gratis.',
    },
  },
  {
    // Niente `authGuard`: vedi il commento sulla rotta `lezioni`. ⚠️ Questa ha
    // richiesto anche di cambiare la regola in `public/_redirects` da `/live/*`
    // a `/live/:id/stanza`: lo splat catturava pure `/live/` e le avrebbe
    // servito la shell vuota al posto del suo HTML prerenderizzato.
    path: 'live',
    loadComponent: () =>
      import('./features/live/live.component').then((m) => m.LiveComponent),
    title: 'Lezioni di poker dal vivo per Spin & Go — Best Fish Forever',
    data: {
      description:
        'Le sessioni dal vivo della scuola, in una sala interna al sito: si guarda, si fanno domande e si condivide lo schermo con i coach. Calendario per gli iscritti.',
    },
  },
  {
    // Sala on-site (LIVEKIT). Il gate per tier vero è il 403 del backend sul
    // token; authGuard impedisce solo l'accesso da anonimo.
    path: 'live/:id/stanza',
    loadComponent: () =>
      import('./features/live-room/live-room.component').then(
        (m) => m.LiveRoomComponent,
      ),
    canActivate: [authGuard],
    title: 'Sala live — Best Fish Forever',
  },
  {
    // Pubblica di proposito: prezzi visibili a tutti (SEO/condivisione/conversione).
    // L'acquisto è gated lato componente (anonimo → login) + API (request/me sotto JWT).
    path: 'abbonati',
    loadComponent: () =>
      import('./features/subscribe/subscribe.component').then(
        (m) => m.SubscribeComponent,
      ),
    title: 'Abbonati — Best Fish Forever',
    data: {
      description:
        'Cosa è gratis e cosa comprende l’abbonamento a Best Fish Forever: archivio video e due lezioni dal vivo a settimana. 30 giorni, nessun rinnovo automatico.',
    },
  },
  {
    // Sezione guide: contenuto evergreen, distinto dalle news. ⚠️ Il contenuto
    // vive in `features/guides/guides.data.ts`, non nel CMS: deve stare
    // nell'HTML prerenderizzato sempre, e le news non lo garantiscono (un
    // articolo pubblicato fra due build non e' nel manifest).
    path: 'guide',
    loadComponent: () =>
      import('./features/guides/guides-list.component').then(
        (m) => m.GuidesListComponent,
      ),
    title: 'Guide di strategia per Spin & Go e Twister — Best Fish Forever',
    data: {
      description:
        'Guide gratuite in italiano su Spin & Go e Twister: preflop e push/fold, bankroll, varianza e ICM. Spiegate per intero, senza registrazione.',
    },
  },
  {
    // ⚠️ Una sola rotta per N pagine: title, description e canonical NON possono
    // arrivare dai `data` qui, li imposta il componente da `guides.data.ts`
    // (stesso schema di news/:id). Il prerender enumera gli slug dal file
    // locale — vedi app.routes.server.ts.
    path: 'guide/:slug',
    loadComponent: () =>
      import('./features/guides/guide-detail.component').then(
        (m) => m.GuideDetailComponent,
      ),
    title: 'Guide — Best Fish Forever',
  },
  {
    // Glossario: le voci vivono in `features/glossario/glossario.data.ts`,
    // stesso schema delle guide (contenuto strutturato nel repo, prerender
    // dagli slug del file). Nasce dalla misura del 19/09/2026: la domanda su
    // «X poker significato» non dipende dal formato, quella su «spin» in
    // Italia quasi non esiste.
    path: 'glossario',
    loadComponent: () =>
      import('./features/glossario/glossario-list.component').then(
        (m) => m.GlossarioListComponent,
      ),
    title: 'Glossario del poker: termini e significati — Best Fish Forever',
    data: {
      description:
        'I termini del poker spiegati in italiano, con l’angolo Spin & Go e Twister: cip, limp, shove, squeeze, equity, ICM, push/fold e altri. Gratis, senza account.',
    },
  },
  {
    // Una sola rotta per N voci: title, description e canonical li imposta il
    // componente da `glossario.data.ts` (idioma di guide/:slug).
    path: 'glossario/:slug',
    loadComponent: () =>
      import('./features/glossario/glossario-detail.component').then(
        (m) => m.GlossarioDetailComponent,
      ),
    title: 'Glossario — Best Fish Forever',
  },
  {
    path: 'news',
    loadComponent: () =>
      import('./features/news/news-list/news-list.component').then(
        (m) => m.NewsListComponent,
      ),
    // ⚠️ Copia di `TITOLO_INDICE`/`DESCRIZIONE_INDICE` in
    // `functions/lib/render-news.mjs`: le due rese devono dire la stessa cosa,
    // e a sorvegliarle c'è `scripts/lib/news-render.test.mjs` (che però NON
    // gira in `npm run build` — va lanciato a mano con `npm run test:scripts`).
    title: 'Notizie dal mondo del poker — Best Fish Forever',
    data: {
      description:
        'Notizie di poker in italiano: tornei dal vivo, circuito online, regolamentazione e industria, lette con l’occhio di chi studia il gioco.',
    },
  },
  {
    // Niente `authGuard`: vedi il commento sulla rotta `lezioni` — una rotta
    // guardata non è prerenderizzabile, e senza prerender Google riceveva la
    // shell CSR col canonical della home. Gate nel componente, dati protetti
    // dal backend (`GET /documents` è JwtAuthGuard, il download è firmato).
    path: 'docs',
    loadComponent: () =>
      import('./features/docs/docs.component').then((m) => m.DocsComponent),
    title: 'Materiali e filtri PT4 per Spin & Go — Best Fish Forever',
    data: {
      description:
        'Filtri e report per PokerTracker 4, PDF e fogli di calcolo per studiare Spin & Go e Twister lontano dal tavolo. Riservati agli iscritti, registrazione gratuita.',
    },
  },
  {
    // 3 Max Hyper Awards (voce di registro A20). Pubblica e prerenderizzata:
    // il gate delle proposte e del voto sta nel componente, non sulla rotta
    // (una rotta con `authGuard` non si prerenderizza).
    path: 'awards',
    loadComponent: () =>
      import('./features/awards/awards.component').then(
        (m) => m.AwardsComponent,
      ),
    title: '3 Max Hyper Awards 2026 — Best Fish Forever',
    data: {
      description:
        'Il premio della comunità per i giocatori italiani di Spin & Go e Twister: proponi i tuoi candidati, vota i finalisti e segui la premiazione in diretta.',
    },
  },
  {
    // ⚠️ Rotta CLIENT e noindex: il token sta nel frammento dell'indirizzo, e
    // una pagina d'invito non ha niente da dire a un motore di ricerca. Nessun
    // `authGuard`: chi è stato invitato deve poter RIFIUTARE senza registrarsi.
    path: 'awards/invito',
    loadComponent: () =>
      import('./features/awards/awards-invito.component').then(
        (m) => m.AwardsInvitoComponent,
      ),
    title: 'Invito ai 3 Max Hyper Awards — Best Fish Forever',
    data: {
      description: 'Il tuo invito ai 3 Max Hyper Awards 2026.',
      noindex: true,
    },
  },
  {
    path: 'affiliazioni',
    loadComponent: () =>
      import('./features/affiliations/affiliations.component').then(
        (m) => m.AffiliationsComponent,
      ),
    // ⚠️ Testo deliberatamente NEUTRO: questa pagina è prerenderizzata, quindi
    // title e description finiscono nell'HTML indicizzabile e nella SERP. Qui
    // niente marchi di operatore, niente nomi di formato e niente linguaggio
    // promozionale sulle condizioni: le offerte vere stanno dietro login.
    // Non "migliorare" per SEO — vedi PLAN-affiliazioni.md §9.3 e §11.
    title: 'Affiliazioni — Best Fish Forever',
    data: {
      description:
        'Il programma di affiliazione di Best Fish Forever: come funziona e come si richiede dal tuo account. Condizioni riservate agli iscritti. 18+, gioca responsabilmente.',
      // ⚠️ noindex: la pagina è prerenderizzata E linkata dalla nav di OGNI
      // pagina, quindi la sola esclusione dalla sitemap (gen-sitemap.mjs,
      // ESCLUSE) non la teneva fuori dall'indice — una sitemap dice a Google
      // cosa guardare, non cosa ignorare. Il programma invia per email link
      // affiliati a sale da gioco: promuoverlo in ricerca è esattamente ciò
      // che l'art. 9 del DL 87/2018 vieta. `follow` resta, così i link verso
      // il resto del sito continuano a valere.
      noindex: true,
    },
  },
  {
    // ⚠️ Niente `authGuard` dal 27/08/2026: la pagina è pubblica e
    // prerenderizzata, e il gate vive nel componente. Prima un visitatore che
    // toccava «Negozio» nel menu — presente su OGNI pagina pubblica — vedeva
    // solo un form di login, senza sapere che cosa ci fosse dietro.
    // ⚠️ Il ramo anonimo del template è scritto sotto vincolo art. 9
    // DL 87/2018: nessun prezzo in punti, nessuna card gadget, nessun accenno
    // a come i punti si guadagnano. Il commento in testa a
    // shop.component.html elenca le tre cose e il perché.
    path: 'negozio',
    loadComponent: () =>
      import('./features/shop/shop.component').then((m) => m.ShopComponent),
    title: 'Negozio della scuola: punti BFF, buoni e abbonamenti — Best Fish Forever',
    data: {
      description:
        'Il negozio di Best Fish Forever: qui i punti BFF assegnati agli iscritti diventano buoni sconto e abbonamenti.',
    },
  },
  {
    path: 'news/:id',
    loadComponent: () =>
      import('./features/news/news-detail/news-detail.component').then(
        (m) => m.NewsDetailComponent,
      ),
    title: 'News — Best Fish Forever',
  },
  {
    path: 'login',
    loadComponent: () =>
      import('./features/auth/login/login.component').then(
        (m) => m.LoginComponent,
      ),
    canActivate: [guestGuard],
    title: 'Accedi — Best Fish Forever',
  },
  {
    path: 'registrazione',
    loadComponent: () =>
      import('./features/auth/register/register.component').then(
        (m) => m.RegisterComponent,
      ),
    canActivate: [guestGuard],
    title: 'Registrati — Best Fish Forever',
  },
  {
    path: 'verifica-email',
    loadComponent: () =>
      import('./features/auth/verify-email/verify-email.component').then(
        (m) => m.VerifyEmailComponent,
      ),
    title: 'Verifica email — Best Fish Forever',
  },
  {
    path: 'recupera-verifica',
    loadComponent: () =>
      import(
        './features/auth/resend-verification/resend-verification.component'
      ).then((m) => m.ResendVerificationComponent),
    title: 'Reinvia verifica — Best Fish Forever',
  },
  {
    path: 'password-dimenticata',
    loadComponent: () =>
      import(
        './features/auth/forgot-password/forgot-password.component'
      ).then((m) => m.ForgotPasswordComponent),
    title: 'Password dimenticata — Best Fish Forever',
  },
  {
    path: 'reimposta-password',
    loadComponent: () =>
      import('./features/auth/reset-password/reset-password.component').then(
        (m) => m.ResetPasswordComponent,
      ),
    title: 'Reimposta password — Best Fish Forever',
  },
  {
    path: 'account',
    loadComponent: () =>
      import('./features/account/account.component').then(
        (m) => m.AccountComponent,
      ),
    canActivate: [authGuard],
    title: 'Il mio account — Best Fish Forever',
  },
  {
    // Dashboard admin: la shell (sidebar) è il padre, ogni sezione una rotta
    // figlia lazy. ⚠️ I children DEVONO restare un array letterale inline con
    // path letterali: la guardia rotte (scripts/lib/route-inventory.mjs) li
    // appiattisce così — `loadChildren` le è INVISIBILE e via _redirects la
    // rotta tornerebbe a ricevere l'HTML della home, in silenzio. Ogni figlio
    // dichiara il suo `title` (il listener SEO scende alla foglia).
    path: 'admin',
    loadComponent: () =>
      import('./features/admin/admin.component').then((m) => m.AdminComponent),
    canActivate: [roleGuard(['ADMIN'])],
    children: [
      {
        // Panoramica; la guard traduce i vecchi ?tab= delle email inviate
        path: '',
        canActivate: [adminTabCompatGuard],
        loadComponent: () =>
          import('./features/admin/admin-overview/admin-overview.component').then(
            (m) => m.AdminOverviewComponent,
          ),
        title: 'Admin — Best Fish Forever',
      },
      {
        path: 'lezioni',
        loadComponent: () =>
          import('./features/admin/admin-lessons/admin-lessons.component').then(
            (m) => m.AdminLessonsComponent,
          ),
        title: 'Admin · Lezioni — Best Fish Forever',
      },
      {
        path: 'live',
        loadComponent: () =>
          import('./features/admin/admin-live/admin-live.component').then(
            (m) => m.AdminLiveComponent,
          ),
        title: 'Admin · Live — Best Fish Forever',
      },
      {
        path: 'news',
        loadComponent: () =>
          import('./features/admin/admin-news/admin-news.component').then(
            (m) => m.AdminNewsComponent,
          ),
        title: 'Admin · News — Best Fish Forever',
      },
      {
        path: 'redazione',
        loadComponent: () =>
          import(
            './features/admin/admin-redazione/admin-redazione.component'
          ).then((m) => m.AdminRedazioneComponent),
        title: 'Admin · Redazione — Best Fish Forever',
      },
      {
        path: 'canale',
        loadComponent: () =>
          import('./features/admin/admin-canale/admin-canale.component').then(
            (m) => m.AdminCanaleComponent,
          ),
        title: 'Admin · Canale — Best Fish Forever',
      },
      {
        path: 'awards',
        loadComponent: () =>
          import('./features/admin/admin-awards/admin-awards.component').then(
            (m) => m.AdminAwardsComponent,
          ),
        title: 'Admin · Awards — Best Fish Forever',
      },
      {
        path: 'fonti',
        loadComponent: () =>
          import('./features/admin/admin-fonti/admin-fonti.component').then(
            (m) => m.AdminFontiComponent,
          ),
        title: 'Admin · Fonti — Best Fish Forever',
      },
      {
        path: 'documenti',
        loadComponent: () =>
          import(
            './features/admin/admin-documents/admin-documents.component'
          ).then((m) => m.AdminDocumentsComponent),
        title: 'Admin · Documenti — Best Fish Forever',
      },
      {
        path: 'negozio',
        loadComponent: () =>
          import('./features/admin/admin-shop/admin-shop.component').then(
            (m) => m.AdminShopComponent,
          ),
        title: 'Admin · Negozio — Best Fish Forever',
      },
      {
        path: 'iscritti',
        loadComponent: () =>
          import('./features/admin/admin-users/admin-users.component').then(
            (m) => m.AdminUsersComponent,
          ),
        title: 'Admin · Iscritti — Best Fish Forever',
      },
      {
        path: 'richieste',
        loadComponent: () =>
          import(
            './features/admin/admin-subscription-requests/admin-subscription-requests.component'
          ).then((m) => m.AdminSubscriptionRequestsComponent),
        title: 'Admin · Richieste — Best Fish Forever',
      },
      {
        path: 'sconti',
        loadComponent: () =>
          import(
            './features/admin/admin-discounts/admin-discounts.component'
          ).then((m) => m.AdminDiscountsComponent),
        title: 'Admin · Sconti — Best Fish Forever',
      },
      {
        path: 'affiliazioni',
        loadComponent: () =>
          import(
            './features/admin/admin-affiliations/admin-affiliations.component'
          ).then((m) => m.AdminAffiliationsComponent),
        title: 'Admin · Affiliazioni — Best Fish Forever',
      },
      {
        path: 'partecipazione',
        loadComponent: () =>
          import(
            './features/admin/admin-participation/admin-participation.component'
          ).then((m) => m.AdminParticipationComponent),
        title: 'Admin · Partecipazione — Best Fish Forever',
      },
      {
        // ⚠️ Rotta figlia INLINE con `path` letterale: `loadChildren` e'
        // invisibile a `check-routes.mjs` e consegnerebbe alla rotta l'HTML
        // della home, in silenzio. La regola `/admin/*` di `_redirects` copre
        // gia' ogni nuovo segmento.
        path: 'replayer',
        loadComponent: () =>
          import(
            './features/admin/admin-replayer/admin-replayer.component'
          ).then((m) => m.AdminReplayerComponent),
        title: 'Admin · Replayer — Best Fish Forever',
      },
      {
        path: 'stakings',
        loadComponent: () =>
          import(
            './features/admin/admin-stakings/admin-stakings.component'
          ).then((m) => m.AdminStakingsComponent),
        title: 'Admin · Stakings — Best Fish Forever',
      },
      {
        path: 'conteggi-mensili',
        loadComponent: () =>
          import(
            './features/admin/admin-conteggi-mensili/admin-conteggi-mensili.component'
          ).then((m) => m.AdminConteggiMensiliComponent),
        // Chiede prima di buttare via i numeri scritti e non salvati.
        canDeactivate: [(c: AdminConteggiMensiliComponent) => c.puoUscire()],
        title: 'Admin · Conteggi mensili — Best Fish Forever',
      },
      {
        path: 'statistiche',
        loadComponent: () =>
          import('./features/admin/admin-stats/admin-stats.component').then(
            (m) => m.AdminStatsComponent,
          ),
        title: 'Admin · Statistiche — Best Fish Forever',
      },
      {
        path: 'log',
        loadComponent: () =>
          import('./features/admin/admin-audit/admin-audit.component').then(
            (m) => m.AdminAuditComponent,
          ),
        title: 'Admin · Log — Best Fish Forever',
      },
    ],
  },
  {
    path: 'privacy',
    loadComponent: () =>
      import('./features/legal/privacy/privacy.component').then(
        (m) => m.PrivacyComponent,
      ),
    title: 'Informativa privacy — Best Fish Forever',
    data: {
      description:
        'Informativa sulla privacy di Best Fish Forever: come trattiamo e proteggiamo i dati personali degli utenti.',
    },
  },
  {
    path: 'cookie-policy',
    loadComponent: () =>
      import('./features/legal/cookie-policy/cookie-policy.component').then(
        (m) => m.CookiePolicyComponent,
      ),
    title: 'Cookie policy — Best Fish Forever',
    data: {
      description:
        'Cookie policy di Best Fish Forever: quali cookie usiamo e come gestire le preferenze.',
    },
  },
  {
    path: 'condizioni-uso',
    loadComponent: () =>
      import('./features/legal/condizioni-uso/condizioni-uso.component').then(
        (m) => m.CondizioniUsoComponent,
      ),
    title: "Condizioni d'uso — Best Fish Forever",
    data: {
      description:
        "Le condizioni d'uso di Best Fish Forever: account, abbonamento, recesso e come si possono usare lezioni e materiali.",
    },
  },
  {
    // ⚠️ Rotta di PRIMO LIVELLO, non `/news/redazione`: quest'ultima
    // collide con la rotta parametrica dell'articolo (`news/:id`) e
    // finirebbe dentro l'include `/news/*` della Pages Function.
    path: 'redazione',
    loadComponent: () =>
      import('./features/legal/redazione/redazione.component').then(
        (m) => m.RedazioneComponent,
      ),
    title: 'Redazione — Best Fish Forever',
    data: {
      description:
        'Chi scrive le notizie di Best Fish Forever, chi ne risponde e a chi scrivere per segnalazioni e rettifiche.',
    },
  },
  {
    path: 'policy-editoriale',
    loadComponent: () =>
      import(
        './features/legal/policy-editoriale/policy-editoriale.component'
      ).then((m) => m.PolicyEditorialeComponent),
    title: 'Policy editoriale — Best Fish Forever',
    data: {
      description:
        'Come citiamo le fonti, come usiamo l\'intelligenza artificiale, come correggiamo un errore e come chiedere una rettifica.',
    },
  },
  {
    // 404 lato client (navigazione interna verso un URL inesistente). Il 404
    // vero, con lo status HTTP giusto, lo serve public/404.html: Cloudflare
    // Pages lo restituisce sugli URL che non corrispondono a nessun asset ne'
    // a nessuna regola di _redirects.
    path: '**',
    loadComponent: () =>
      import('./features/not-found/not-found.component').then(
        (m) => m.NotFoundComponent,
      ),
    title: 'Pagina non trovata — Best Fish Forever',
    data: {
      description:
        'La pagina che cercavi non esiste o è stata spostata. Torna alla home di Best Fish Forever.',
      noindex: true,
    },
  },
];
