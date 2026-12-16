import { BrowserRouter } from 'react-router-dom';
import { AppErrorBoundary } from './components/ui/AppErrorBoundary';
import { InAppDownloadAssistant } from './components/ui/InAppDownloadAssistant';
import { ThemeProvider } from './hooks/useTheme';
import { ToastProvider } from './hooks/useToast';
import { AppRoutes } from './routes/AppRouter';

export default function App() {
  return (
    <AppErrorBoundary>
      <ThemeProvider>
        <ToastProvider>
          <BrowserRouter>
            <InAppDownloadAssistant />
            <AppRoutes />
          </BrowserRouter>
        </ToastProvider>
      </ThemeProvider>
    </AppErrorBoundary>
  );
}
