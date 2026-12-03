import { createRoot } from 'react-dom/client';
import './style.css';
import Join from './pages/Join.jsx';
import Play from './pages/Play.jsx';
import Admin from './pages/Admin.jsx';
import Screen from './pages/Screen.jsx';
const p = location.pathname;
const Page = p.startsWith('/admin') ? Admin : p.startsWith('/screen') ? Screen : p.startsWith('/play') ? Play : Join;
createRoot(document.getElementById('root')).render(<Page />);
