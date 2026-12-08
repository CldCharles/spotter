import { messages } from '../i18n/i18n';

// Forms check their fields themselves (`noValidate`): on iPhone, the browser's own "Fill out
// this field" bubble can stay stuck on screen, and it speaks the phone's language rather than
// the app's. The fields keep `required` and `minLength`; this reads them and gives a message
// for the app to show, focusing the first wrong field.

function describe(field: HTMLInputElement | HTMLTextAreaElement): string {
  const label = field.labels?.[0]?.textContent?.trim();
  return label || field.getAttribute('aria-label') || field.placeholder || messages().validate.thisField;
}

/** The problem with the first invalid field of the form, or null when everything is filled in. */
export function invalidMessage(form: HTMLFormElement): string | null {
  const { validate } = messages();
  for (const element of Array.from(form.elements)) {
    if (!(element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement)) continue;
    const { validity } = element;
    if (validity.valid) continue;
    element.focus();
    if (element instanceof HTMLInputElement && element.type === 'checkbox') return validate.checkbox;
    if (validity.valueMissing) return validate.missing(describe(element));
    if (validity.tooShort) return validate.tooShort(describe(element), element.minLength);
    return validate.invalid(describe(element));
  }
  return null;
}
