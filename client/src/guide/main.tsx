import { I18nProvider } from '../i18n';
import { createRoot } from 'react-dom/client';
import '../interaction';
import Guide from './Guide';

createRoot(document.getElementById('root')!).render(<I18nProvider><Guide /></I18nProvider>);
