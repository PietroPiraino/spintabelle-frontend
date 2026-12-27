/**
 * Copia un testo negli appunti. Dice se ci è riuscito: chi chiama mostra
 * l'esito, perché un pulsante «Copia» che non dice niente si ripreme.
 *
 * ⚠️ Il ripiego serve davvero: `navigator.clipboard` manca fuori da https e su
 * alcuni browser dentro le app (Instagram, Facebook), da cui arriva parte delle
 * visite. ⚠️ Il campo d'appoggio è fuori schermo e mai `display: none`: un campo
 * non disegnato non si può selezionare.
 */
export async function copiaTesto(testo: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(testo);
    return true;
  } catch {
    const campo = document.createElement('textarea');
    campo.value = testo;
    campo.setAttribute('readonly', '');
    campo.style.position = 'fixed';
    campo.style.left = '-9999px';
    document.body.appendChild(campo);
    campo.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    campo.remove();
    return ok;
  }
}
