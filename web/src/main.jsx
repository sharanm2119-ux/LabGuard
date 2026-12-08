import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import './styles.css';
import { getUser } from './lib/api.js';
import Home from './pages/Home.jsx';
import Report from './pages/Report.jsx';
import Admin from './pages/Admin.jsx';
import Safety from './pages/Safety.jsx';
import Log from './pages/Log.jsx';

const HOME_FOR = { instructor: '/report', admin: '/admin', safety: '/safety' };

function Guard({ role, children }) {
  const u = getUser();
  if (!u) return <Navigate to="/" replace />;
  if (role && !role.includes(u.role)) return <Navigate to={HOME_FOR[u.role]} replace />;
  return children;
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/report" element={<Guard role={['instructor']}><Report /></Guard>} />
        <Route path="/admin" element={<Guard role={['admin']}><Admin /></Guard>} />
        <Route path="/log" element={<Guard role={['admin']}><Log /></Guard>} />
        <Route path="/safety" element={<Guard role={['safety']}><Safety /></Guard>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);

