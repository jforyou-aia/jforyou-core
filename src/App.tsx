import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { AuthProvider } from '@/auth/AuthContext'
import { AuthReadyGate } from '@/auth/AuthReadyGate'
import { ProtectedRoute } from '@/auth/ProtectedRoute'
import { AuthPage } from '@/pages/Auth'
import { AuthCallbackPage } from '@/pages/AuthCallback'
import { DashboardPage } from '@/pages/Dashboard'
import { ForbiddenPage } from '@/pages/Forbidden'

function AppRoutes() {
  return (
    <Routes>
      <Route path="/auth" element={<AuthPage />} />
      <Route path="/auth/callback" element={<AuthCallbackPage />} />
      <Route path="/forbidden" element={<ForbiddenPage />} />
      <Route
        path="/*"
        element={
          <ProtectedRoute>
            <Routes>
              <Route path="/" element={<DashboardPage />} />
            </Routes>
          </ProtectedRoute>
        }
      />
    </Routes>
  )
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AuthReadyGate>
          <AppRoutes />
        </AuthReadyGate>
      </BrowserRouter>
    </AuthProvider>
  )
}
