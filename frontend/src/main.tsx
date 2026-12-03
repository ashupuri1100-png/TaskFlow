import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import './tailwind.css';
import './styles.css';
import TaskFlowApp from './App';

createRoot(document.getElementById('root')!).render(<StrictMode><TaskFlowApp /></StrictMode>);
