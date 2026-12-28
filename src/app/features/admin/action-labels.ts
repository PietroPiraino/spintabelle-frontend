/**
 * Etichette italiane delle azioni del log admin (`AdminActionLog.action`).
 *
 * Mappa UNICA per i TRE punti che stampano le stesse azioni: il log globale
 * (admin-audit), lo storico del singolo iscritto (admin-users) e la striscia
 * "Ultime azioni" della Panoramica (admin-overview). Prima viveva copiata in
 * due componenti e aggiornarne una sola lasciava lo slug grezzo visibile
 * nell'altra — un'azione nuova va aggiunta QUI e in nessun altro posto.
 */
export const ACTION_LABELS: Record<string, string> = {
  // ⚠️ Le tre stringhe sono VERBATIM quelle della union `AdminAction` nel
  // backend: se divergono, il tab Log stampa lo slug grezzo.
  'approve-channel-video': 'Video del canale messo in home',
  'reject-channel-video': 'Video del canale scartato',
  'remove-channel-video': 'Video del canale tolto dalla home',
  'set-expiry': 'Scadenza modificata',
  'add-days': 'Giorni aggiunti all’abbonamento',
  'grant-subscription': 'Abbonamento concesso',
  'set-role': 'Ruolo modificato',
  'edit-profile': 'Dati modificati',
  'suspend-content': 'Accesso ai contenuti sospeso',
  'restore-content': 'Accesso ai contenuti riattivato',
  'extra-lessons': 'Altre 10 lezioni date',
  'download-dossier': 'Fascicolo scaricato',
  'grant-discount-eligibility': 'Codice sconto assegnato',
  'revoke-discount-eligibility': 'Codice sconto revocato',
  'create-discount': 'Codice sconto creato',
  'update-discount': 'Codice sconto modificato',
  'delete-discount': 'Codice sconto eliminato',
  'create-gadget': 'Gadget creato',
  'update-gadget': 'Gadget modificato',
  'delete-gadget': 'Gadget eliminato',
  'fulfill-order': 'Ordine evaso',
  'cancel-order': 'Ordine annullato',
  'approve-affiliation': 'Affiliazione approvata',
  'reject-affiliation': 'Affiliazione rifiutata',
  'revoke-affiliation': 'Affiliazione revocata',
  'note-affiliation': 'Nota interna affiliazione',
  'resend-affiliation': 'Email affiliazione reinviata',
  // ⚠️ Mancava dal 07/09/2026: il backend la scrive a ogni inserimento
  // retroattivo, e il tab Log stampava lo slug grezzo.
  'manual-affiliation': 'Affiliazione registrata a mano',
  'credit-affiliation-points': 'Punti mensili accreditati agli affiliati',
  'create-poker-room': 'Sala creata',
  'update-poker-room': 'Sala modificata',
  'delete-poker-room': 'Sala eliminata',
  // Redazione — le decisioni sulla coda. ⚠️ Il backend le SCRIVE già (Fase 0 è
  // live): senza queste righe il tab Log, lo storico per-iscritto e la
  // Panoramica stampano lo slug grezzo ("approve-news") su ogni decisione
  // presa finora.
  'approve-news': 'Articolo pubblicato',
  'discord-news': 'Articolo annunciato su Discord',
  'reject-news': 'Articolo scartato',
  'postpone-news': 'Articolo riportato in bozza',
  'snooze-news': 'Articolo rimandato',
  'retract-news': 'Articolo ritirato',
  'rectify-news': 'Rettifica pubblicata',
  'create-news': 'Articolo creato',
  'update-news': 'Articolo modificato',
  'delete-news': 'Articolo eliminato',
  // Redazione — la targa social. ⚠️ È un'azione a sé e non un `update-news`:
  // nel log si legge «ho rifatto la copertina» invece di «ho modificato
  // l'articolo», che è l'unica domanda che si fa a quel registro quando
  // un'anteprima condivisa mostra ancora il titolo vecchio.
  'cover-news': 'Copertina social generata',
  // Redazione — modalità assenza (§3.5). ⚠️ Sono due azioni e non una con un
  // flag: nel log si legge a colpo d'occhio quando la generazione si è fermata
  // e quando è ripartita, che è l'unica domanda che si fa a quel registro.
  'news-pause': 'Generazione news in pausa',
  'news-resume': 'Generazione news riattivata',
  // Sorgenti dell'ingest (Fase 2): dichiarate nella union AdminAction ma non
  // ancora scritte da nessun call-site — l'etichetta c'è perché il giorno in cui
  // lo saranno il log non debba mostrare uno slug.
  // Registro degli staking. ⚠️ Le stesse quattro stringhe, VERBATIM, sono la
  // union `AdminAction` del backend: divergendo, il tab Log, lo storico
  // per-iscritto e la Panoramica stamperebbero lo slug grezzo — e il backend
  // non se ne accorgerebbe, perché la union la soddisfa lui.
  'add-staking-movement': 'Movimento di staking registrato',
  'close-staking': 'Registro staking chiuso',
  'reopen-staking': 'Registro staking riaperto',
  // ⚠️ Completa un'annotazione che non è mai esistita su un movimento
  // storico: NON è una rettifica di un importo, che il registro vieta.
  'attribute-staking-wallet': 'Portafoglio attribuito a un movimento',
  'note-staking': 'Nota interna staking',
  // Lezioni live (dal 12/10/2026): chi ha chiuso o riaperto la sala per tutti.
  // L'autore può essere anche un COACH che conduce, non solo un admin.
  'end-live': 'Live chiusa per tutti',
  'reopen-live': 'Live riaperta',
  'create-news-source': 'Fonte news aggiunta',
  'update-news-source': 'Fonte news modificata',
  'delete-news-source': 'Fonte news rimossa',
  // Conteggi mensili (voce di registro A18). ⚠️ Le stesse quindici stringhe,
  // VERBATIM, sono nella union `AdminAction` del backend: divergendo, il tab
  // Log, lo storico per-iscritto e la Panoramica stamperebbero lo slug grezzo —
  // e il backend non se ne accorgerebbe, perché la union la soddisfa lui.
  'open-accounting-month': 'Mese contabile aperto',
  'close-accounting-month': 'Mese contabile chiuso',
  'reopen-accounting-month': 'Mese contabile riaperto',
  'note-accounting-month': 'Nota sul mese contabile',
  'add-accounting-entry': 'Voce di contabilità aggiunta',
  'update-accounting-entry': 'Voce di contabilità modificata',
  'delete-accounting-entry': 'Voce di contabilità eliminata',
  'create-recurring-expense': 'Spesa ricorrente aggiunta',
  'update-recurring-expense': 'Spesa ricorrente modificata',
  'delete-recurring-expense': 'Spesa ricorrente rimossa',
  'create-staked-player': 'Stakato aggiunto',
  'delete-staked-player': 'Stakato rimosso',
  'send-conteggio-prospectus': 'Prospetto inviato al giocatore',
  'credit-rakeback-points': 'Punti accreditati dal rakeback',
  'add-partner-transfer': 'Versamento fra casse registrato',
  'delete-partner-transfer': 'Versamento fra casse rimosso',
  'update-staked-player': 'Stakato modificato',
  'save-staked-month': 'Conteggio stakati salvato',
  'register-staking-settlement': 'Conteggio portato sul registro staking',
  'register-fixed-expenses': 'Spese fisse registrate',
  // ⚠️ Le due scritture che funzionano anche a mese CHIUSO: il denaro arriva
  // dopo la chiusura, e dire in quale tasca è finito non tocca il margine.
  'register-agent-payment': 'Incasso dall’agente registrato',
  'settle-staked-players': 'Movimenti coi giocatori registrati',
  'create-rakeback-account': 'Conto rakeback aggiunto',
  'update-rakeback-account': 'Conto rakeback modificato',
  'delete-rakeback-account': 'Conto rakeback rimosso',
  'save-rakeback-month': 'Rakeback del mese salvato',
  // ⚠️ Non è dei conteggi ma delle richieste di abbonamento, ed è la prima
  // scrittura del progetto che cambia un importo GIÀ registrato: nel log la
  // coppia prima/dopo è tutta la traccia di rettifica che resta.
  'edit-subscription-payment': 'Incasso abbonamento corretto',
  // 3 Max Hyper Awards (voce di registro A20).
  'update-awards-edition': 'Date dei premi aggiornate',
  'invite-awards-candidate': 'Candidato ai premi invitato',
  'add-awards-categories': 'Categorie aggiunte a un candidato',
  'renew-awards-invite': 'Nuovo link d’invito ai premi',
  'remove-awards-candidate': 'Candidato tolto dai premi',
  'record-awards-consent': 'Consenso per messaggio registrato',
  'withdraw-awards-candidate': 'Candidatura ritirata per conto dell’interessato',
  'send-awards-announcement': 'Email Awards inviata',
  'set-awards-finalist': 'Rosa dei premi modificata',
  'publish-awards-finalists': 'Rosa finale dei premi pubblicata',
  'cancel-awards-vote': 'Voto dei premi annullato',
};

/** Etichetta leggibile o, per un'azione non ancora mappata, lo slug grezzo. */
export function actionLabel(action: string): string {
  return ACTION_LABELS[action] ?? action;
}
