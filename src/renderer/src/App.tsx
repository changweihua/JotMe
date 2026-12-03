// src/renderer/src/App.tsx
import React, { useEffect } from 'react';
import { RouterProvider } from 'react-router-dom';
import { router } from './router';
import { useThemeStore } from './stores/themeStore';
import { useGlisseStore } from './stores/glisseStore';
import { useLanguageStore } from './stores/languageStore';
import { ToastProvider } from './components/Toast';
import { ErrorBoundary } from './components/ErrorBoundary';

function App() {
  const initTheme = useThemeStore((s) => s.init);
  const initGlisse = useGlisseStore((s) => s.init);
  const initLanguage = useLanguageStore((s) => s.init);

  useEffect(() => {
    initTheme();
    initGlisse();
    initLanguage();
  }, [initTheme, initGlisse, initLanguage]);

  return (
    <ErrorBoundary>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </ErrorBoundary>
  );
}

export default App;
