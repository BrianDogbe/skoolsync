import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { loadTheme } from './lib/storage';
import './index.css';

// Apply the saved theme before anything renders, including the sign-in screen.
if (loadTheme() === 'dark') document.documentElement.classList.add('dark');

createRoot(document.getElementById('root')!).render(<App />);
