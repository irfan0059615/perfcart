import { Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import Header from './components/Header.jsx';
import Footer from './components/Footer.jsx';
import PerformanceHud from './components/PerformanceHud.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import { ThemeProvider } from './context/ThemeContext.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import ScrollToTop from './components/ScrollToTop.jsx';
import { SkeletonGrid } from './components/Skeleton.jsx';
import {
  Home,
  Products,
  ProductDetail,
  Cart,
  Login,
  Register,
  Checkout,
  Orders,
} from '@routes';

function PageLoader() {
  return (
    <div className="page-loader-skeleton" aria-label="Loading page content" aria-busy="true">
      <div className="skeleton-line skeleton-title skeleton-box" style={{ maxWidth: 300, height: 32, marginBottom: 24 }}></div>
      <SkeletonGrid count={4} />
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <div className="app-shell">
          <ScrollToTop />
          <Header />
          <main className="container main-content" id="main-content">
            <Suspense fallback={<PageLoader />}>
              <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/products" element={<Products />} />
                <Route path="/products/:id" element={<ProductDetail />} />
                <Route path="/cart" element={<Cart />} />
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />
                <Route
                  path="/checkout"
                  element={
                    <ProtectedRoute>
                      <Checkout />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/orders"
                  element={
                    <ProtectedRoute>
                      <Orders />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="*"
                  element={
                    <div className="empty-results-box" style={{ margin: '60px 0' }}>
                      <h2>404 - Page Not Found</h2>
                      <p>The page you requested could not be located in the application routes.</p>
                    </div>
                  }
                />
              </Routes>
            </Suspense>
          </main>
          <Footer />
          <PerformanceHud />
        </div>
      </ToastProvider>
    </ThemeProvider>
  );
}
