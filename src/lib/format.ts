export const CATEGORIES = [
  'Все',
  'Технологии',
  'Игры',
  'Наука',
  'Кино',
  'Музыка',
  'Образование',
  'Подкасты',
] as const;

export const UPLOAD_CATEGORIES = CATEGORIES.filter((c) => c !== 'Все');

export function pluralRu(n: number, one: string, few: string, many: string): string {
  const abs = Math.abs(Math.floor(n));
  const mod100 = abs % 100;
  const mod10 = abs % 10;
  if (mod100 >= 11 && mod100 <= 19) return many;
  if (mod10 === 1) return one;
  if (mod10 >= 2 && mod10 <= 4) return few;
  return many;
}

export function formatCompactNumber(n: number): string {
  if (n < 1000) return String(n);
  if (n < 1_000_000) {
    const k = n / 1000;
    const str = k >= 100 ? Math.round(k).toString() : k.toFixed(1).replace(/\.0$/, '').replace('.', ',');
    return `${str} тыс.`;
  }
  const m = n / 1_000_000;
  const str = m >= 100 ? Math.round(m).toString() : m.toFixed(1).replace(/\.0$/, '').replace('.', ',');
  return `${str} млн`;
}

export function formatViews(n: number): string {
  if (n < 1000) {
    return `${n} ${pluralRu(n, 'просмотр', 'просмотра', 'просмотров')}`;
  }
  return `${formatCompactNumber(n)} просмотров`;
}

export function formatSubscribers(n: number): string {
  if (n < 1000) {
    return `${n} ${pluralRu(n, 'подписчик', 'подписчика', 'подписчиков')}`;
  }
  return `${formatCompactNumber(n)} подписчиков`;
}

export function formatRelativeTime(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'только что';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) {
    return `${mins} ${pluralRu(mins, 'минуту', 'минуты', 'минут')} назад`;
  }
  const hours = Math.floor(mins / 60);
  if (hours < 24) {
    return `${hours} ${pluralRu(hours, 'час', 'часа', 'часов')} назад`;
  }
  const days = Math.floor(hours / 24);
  if (days === 1) return 'вчера';
  if (days < 7) {
    return `${days} ${pluralRu(days, 'день', 'дня', 'дней')} назад`;
  }
  const weeks = Math.floor(days / 7);
  if (weeks < 5) {
    return `${weeks} ${pluralRu(weeks, 'неделю', 'недели', 'недель')} назад`;
  }
  const months = Math.floor(days / 30);
  if (months < 12) {
    return `${months} ${pluralRu(months, 'месяц', 'месяца', 'месяцев')} назад`;
  }
  const years = Math.floor(days / 365);
  return `${years} ${pluralRu(years, 'год', 'года', 'лет')} назад`;
}

export const AVATAR_COLORS = [
  '#ff3358',
  '#3b82f6',
  '#10b981',
  '#f59e0b',
  '#8b5cf6',
  '#ec4899',
  '#06b6d4',
  '#f97316',
];
