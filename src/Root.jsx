// The whole app with its providers. Loaded only when Supabase is configured.
import { BrowserRouter } from 'react-router-dom'
import App from './App.jsx'
import { ToastProvider } from './components/ui.jsx'
import { AuthProvider } from './context/AuthContext.jsx'
import { DataProvider } from './context/DataContext.jsx'
import { DraftProvider } from './context/DraftContext.jsx'
import { ThemeProvider } from './context/ThemeContext.jsx'

export default function Root() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <DataProvider>
            <DraftProvider>
              <BrowserRouter>
                <App />
              </BrowserRouter>
            </DraftProvider>
          </DataProvider>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  )
}
