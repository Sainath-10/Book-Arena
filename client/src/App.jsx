import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import { ThemeProvider } from './context/ThemeContext.jsx';
import Navbar from './components/layout/Navbar.jsx';
import PublicLayout from './components/layout/PublicLayout.jsx';
import DashboardLayout from './components/layout/DashboardLayout.jsx';
import ProtectedRoute from './components/layout/ProtectedRoute.jsx';
import ScrollToTop from './components/layout/ScrollToTop.jsx';
import Home from './pages/public/Home.jsx';
import Discover from './pages/public/Discover.jsx';
import FacilityDetail from './pages/public/FacilityDetail.jsx';
import Login from './pages/public/Login.jsx';
import Register from './pages/public/Register.jsx';
import NotFound from './pages/public/NotFound.jsx';
import About from './pages/public/About.jsx';
import Privacy from './pages/public/Privacy.jsx';
import Checkout from './pages/customer/Checkout.jsx';
import BookingResult from './pages/customer/BookingResult.jsx';
import MyBookings from './pages/customer/MyBookings.jsx';
import BookingDetail from './pages/customer/BookingDetail.jsx';
import Profile from './pages/customer/Profile.jsx';
import HostDashboard from './pages/host/Dashboard.jsx';
import HostFacilities from './pages/host/Facilities.jsx';
import FacilityForm from './pages/host/FacilityForm.jsx';
import HostCourts from './pages/host/Courts.jsx';
import HostBookings from './pages/host/Bookings.jsx';
import AdminDashboard from './pages/admin/Dashboard.jsx';
import AdminFacilities from './pages/admin/Facilities.jsx';
import AdminUsers from './pages/admin/Users.jsx';
import AdminBookings from './pages/admin/Bookings.jsx';

/**
 * Compatibility redirect for `/owner/...` bookmarks. The path is rewritten to
 * `/host/...`; the protected host route still applies its own role check.
 */
function LegacyOwnerRedirect() {
  const { pathname, search } = useLocation();
  return <Navigate to={`${pathname.replace(/^\/owner/, '/host')}${search}`} replace />;
}

export default function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <ScrollToTop />
        <AuthProvider>
          <ToastProvider>
            {/* One navbar for the whole app. It sits above <Routes>, so moving
                between public pages and any dashboard never remounts it. */}
            <Navbar />
            <Routes>
              <Route element={<PublicLayout />}>
                <Route index element={<Home />} />
                <Route path="facilities" element={<Discover />} />
                <Route path="facilities/:slug" element={<FacilityDetail />} />
                <Route path="about" element={<About />} />
                <Route path="privacy" element={<Privacy />} />
                <Route element={<ProtectedRoute roles={['customer', 'host']} />}>
                  <Route path="checkout/:bookingId" element={<Checkout />} />
                  <Route path="bookings/:id/result" element={<BookingResult />} />
                </Route>
                <Route path="*" element={<NotFound />} />
              </Route>

              <Route path="login" element={<Login />} />
              <Route path="register" element={<Register />} />
              <Route path="owner/*" element={<LegacyOwnerRedirect />} />

              <Route element={<ProtectedRoute roles={['customer', 'host']} />}>
                <Route element={<DashboardLayout />}>
                  <Route path="dashboard/bookings" element={<MyBookings />} />
                  <Route path="dashboard/bookings/:id" element={<BookingDetail />} />
                  <Route path="dashboard/profile" element={<Profile />} />
                </Route>
              </Route>

              <Route element={<ProtectedRoute roles={['host']} />}>
                <Route element={<DashboardLayout />}>
                  <Route path="host" element={<HostDashboard />} />
                  <Route path="host/facilities" element={<HostFacilities />} />
                  <Route path="host/facilities/new" element={<FacilityForm />} />
                  <Route path="host/facilities/:id" element={<FacilityForm />} />
                  <Route path="host/facilities/:id/courts" element={<HostCourts />} />
                  <Route path="host/bookings" element={<HostBookings />} />
                </Route>
              </Route>

              <Route element={<ProtectedRoute roles={['admin']} />}>
                <Route element={<DashboardLayout />}>
                  <Route path="admin" element={<AdminDashboard />} />
                  <Route path="admin/facilities" element={<AdminFacilities />} />
                  <Route path="admin/users" element={<AdminUsers />} />
                  <Route path="admin/profile" element={<Profile />} />
                  <Route path="admin/bookings" element={<AdminBookings />} />
                </Route>
              </Route>

            </Routes>
          </ToastProvider>
        </AuthProvider>
      </BrowserRouter>
    </ThemeProvider>
  );
}
