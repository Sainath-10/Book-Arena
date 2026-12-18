import { Outlet, useLocation } from 'react-router-dom';
import Footer from './Footer.jsx';

// The navbar is rendered once in App above <Routes>, so it stays mounted here
// and in every dashboard. The footer lives here too: public pages get it,
// while authentication and dashboard routes do not use this layout at all. The
// homepage paints its hero behind the floating bar; every other public page
// reserves the bar's height instead.
export default function PublicLayout() {
  const { pathname } = useLocation();
  const isHome = pathname === '/';

  return (
    <div className="flex min-h-screen flex-col">
      <main className={`flex-1 ${isHome ? '' : 'pt-[84px] sm:pt-24'}`}>
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}
