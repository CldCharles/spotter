// Forms check their fields themselves (`noValidate`): on iPhone, the browser's own "Remplissez
// ce champ" bubble can stay stuck on screen. The fields keep `required` and `minLength`; this
// reads them and gives a message for the app to show, focusing the first wrong field.

function describe(field: HTMLInputElement | HTMLTextAreaElement): string {
  const label = field.labels?.[0]?.textContent?.trim();
  return label || field.getAttribute('aria-label') || field.placeholder || 'ce champ';
}

/** The problem with the first invalid field of the form, or null when everything is filled in. */
export function invalidMessage(form: HTMLFormElement): string | null {
  for (const element of Array.from(form.elements)) {
    if (!(element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement)) continue;
    const { validity } = element;
    if (validity.valid) continue;
    element.focus();
    if (element instanceof HTMLInputElement && element.type === 'checkbox') return 'Coche la case pour continuer.';
    if (validity.valueMissing) return `Remplis le champ « ${describe(element)} ».`;
    if (validity.tooShort) return `« ${describe(element)} » : au moins ${element.minLength} caractères.`;
    return `Vérifie le champ « ${describe(element)} ».`;
  }
  return null;
}
