import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { AdminDashboard } from './components/AdminDashboard.tsx';
import './index.css';

const Page = window.location.pathname.replace(/\/+$/, '') === '/admin' ? AdminDashboard : App;

createRoot(document.getElementById('root')!).render(<Page />);
