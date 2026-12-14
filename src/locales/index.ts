import { createI18n } from 'vue-i18n';
import en from './en.ts';
import es from './es.ts';

const messages = {
  en,
  es,
};

const i18n = createI18n({
  legacy: false,
  locale: 'es',
  fallbackLocale: 'es',
  messages,
});

export default i18n;