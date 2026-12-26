import { createRoot } from 'react-dom/client'
import App from './app/App'
import './styles.css'
import './design-system.css'
import './modules/entitlements/time.css'
import './modules/operations/companyDocuments.css'
import './modules/payroll/remuneration.css'
import './modules/payroll/insuranceReductions.css'
import './modules/operations/regulatoryTracker.css'
import './modules/operations/welfare.css'
import './modules/recruiting/enterpriseAts.css'
import './modules/payroll/nhisWebForms.css'

createRoot(document.getElementById('root')!).render(<App />)
