import { useEffect } from 'react'
import type { ReactElement } from 'react'
import { Navigate, Route, Routes, useNavigate } from 'react-router-dom'

import { AppShell } from '@/components/layout/AppShell'
import { RequireAuth } from '@/components/layout/RequireAuth'
import { RequirePermission } from '@/components/layout/RequirePermission'
import { AdminPage } from '@/pages/admin/AdminPage'
import { AttendanceLogsPage } from '@/pages/attendance/AttendanceLogsPage'
import { ForgotPasswordPage } from '@/pages/auth/ForgotPasswordPage'
import { LoginPage } from '@/pages/auth/LoginPage'
import { ResetPasswordPage } from '@/pages/auth/ResetPasswordPage'
import { DashboardPage } from '@/pages/dashboard/DashboardPage'
import { DevicesPage } from '@/pages/devices/DevicesPage'
import { EmployeesPage } from '@/pages/employees/EmployeesPage'
import { ExportsPage } from '@/pages/exports/ExportsPage'
import { useAuth } from '@/store'

/**
 * Converts a simulated session expiry into the contractual redirect:
 * /login?reason=session_expired
 */
function SessionExpiryWatcher() {
  const { expiredAt } = useAuth()
  const navigate = useNavigate()

  useEffect(() => {
    if (expiredAt === null) return
    navigate('/login?reason=session_expired', { replace: true })
  }, [expiredAt, navigate])

  return null
}

/** Keeps signed-in users away from the login screen. */
function PublicOnly({ children }: { children: ReactElement }) {
  const { isAuthenticated } = useAuth()
  if (isAuthenticated) {
    return <Navigate to="/" replace />
  }
  return children
}

export default function App() {
  return (
    <>
      <SessionExpiryWatcher />

      <Routes>
        <Route
          path="/login"
          element={
            <PublicOnly>
              <LoginPage />
            </PublicOnly>
          }
        />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />

        <Route
          element={
            <RequireAuth>
              <AppShell />
            </RequireAuth>
          }
        >
          <Route
            index
            element={
              <RequirePermission permission="dashboard:view">
                <DashboardPage />
              </RequirePermission>
            }
          />
          <Route
            path="attendance"
            element={
              <RequirePermission permission="attendance:view">
                <AttendanceLogsPage />
              </RequirePermission>
            }
          />
          <Route
            path="employees"
            element={
              <RequirePermission permission="employees:view">
                <EmployeesPage />
              </RequirePermission>
            }
          />
          <Route
            path="devices"
            element={
              <RequirePermission permission="devices:view">
                <DevicesPage />
              </RequirePermission>
            }
          />
          <Route
            path="exports"
            element={
              <RequirePermission permission="exports:view">
                <ExportsPage />
              </RequirePermission>
            }
          />
          <Route
            path="admin"
            element={
              <RequirePermission permission="admin:view">
                <AdminPage />
              </RequirePermission>
            }
          />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  )
}
