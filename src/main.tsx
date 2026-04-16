import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App';
import ErrorBoundary from './components/ErrorBoundary';
import './index.css';

declare global {
  interface Window {
    MonacoEnvironment?: {
      getWorkerUrl: (workerId: string, label: string) => string;
    };
  }
}

// Configure Monaco Editor workers for better performance
window.MonacoEnvironment = {
  getWorkerUrl: function (workerId, label) {
    const workers = {
      editorWorkerService: 'monaco-editor/esm/vs/editor/editor.worker?worker',
      typescript: 'monaco-editor/esm/vs/language/typescript/ts.worker?worker',
      json: 'monaco-editor/esm/vs/language/json/json.worker?worker',
      css: 'monaco-editor/esm/vs/language/css/css.worker?worker',
      html: 'monaco-editor/esm/vs/language/html/html.worker?worker',
    };
    const workerUrl = workers[label] || workers.editorWorkerService;
    return new URL(workerUrl, import.meta.url).href;
  }
};

console.log("main.tsx: Mounting application...");
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
