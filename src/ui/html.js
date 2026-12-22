// HTML templates that escape by default.
//
//   html`<p class="${cls}">${name}</p>`
//
// Every interpolated value is escaped unless it is itself the result of html`` (or raw()), so
// forgetting to escape is no longer possible. Arrays are joined, and null, undefined and false
// render as nothing, which makes `${condition && html`...`}` and `${list.map(...)}` work.

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ESCAPES[c]);

/** Markup that is already safe to insert as is. Created by html`` and raw(). */
class SafeHtml {
  constructor(value) {
    this.value = value;
  }

  toString() {
    return this.value;
  }
}

/** Marks a string as trusted markup. Only use it for markup written in the source, never for user data. */
export const raw = value => new SafeHtml(String(value));

export const isSafeHtml = value => value instanceof SafeHtml;

function render(value) {
  if (value instanceof SafeHtml) return value.value;
  if (Array.isArray(value)) return value.map(render).join('');
  if (value === null || value === undefined || value === false) return '';
  return escapeHtml(value);
}

export function html(strings, ...values) {
  let out = strings[0];
  for (let i = 0; i < values.length; i++) out += render(values[i]) + strings[i + 1];
  return new SafeHtml(out);
}

/**
 * Turns an object into HTML attributes: { 'data-id': 'a"b', hidden: true, disabled: false }
 * becomes ` data-id="a&quot;b" hidden`. Values are escaped, and false, null and undefined are left out.
 */
export function attrs(object) {
  return raw(
    Object.entries(object)
      .filter(([, value]) => value !== false && value !== null && value !== undefined)
      .map(([name, value]) => {
        if (!/^[\w:-]+$/.test(name)) throw new Error(`Invalid attribute name: ${name}`);
        return value === true ? ` ${name}` : ` ${name}="${escapeHtml(value)}"`;
      })
      .join(''),
  );
}
