// The list of what is new in Garage, opened from the bell, or from Settings on a small screen.
import { save, state } from '../../core/index.js';
import { dateText } from '../../i18n/format.js';
import { t } from '../../i18n/index.js';
import { NEWS, markNewsSeen, unreadNews } from '../../news.js';
import { render } from '../context.js';
import { openSheet } from '../forms.js';
import { html } from '../html.js';

export function newsSheet() {
  const unread = unreadNews(state);
  openSheet({
    title: t('nav.news'),
    cancelLabel: '',
    saveLabel: t('common.done'),
    body: html`<ul class="news">${NEWS.map(n => html`<li>
      <p class="news-date">${dateText(`${n.date}T12:00`)}${unread.includes(n) ? html` <span class="badge">${t('news.new')}</span>` : ''}</p>
      <h3>${t(`news.${n.id}.title`)}</h3>
      <p>${t(`news.${n.id}.text`)}</p></li>`)}</ul>`,
  });
  if (!unread.length) return;
  markNewsSeen(state);
  save();
  render(); // takes away the dot
}
