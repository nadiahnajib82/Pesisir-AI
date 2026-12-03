// Renders a component inside the i18n provider with the real catalogue for a locale.
import { render } from '@testing-library/react';

import { I18nProvider } from '@/components/i18n/I18nProvider';
import { getCatalogue } from '@/lib/i18n/catalogues';
import type { Locale } from '@/lib/i18n/locales';

export function renderIn(locale: Locale, ui: React.ReactElement) {
  return render(<I18nProvider locale={locale} catalogue={getCatalogue(locale)}>{ui}</I18nProvider>);
}
