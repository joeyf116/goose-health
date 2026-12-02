import { Center, Loader } from '@mantine/core'
import { lazy, Suspense } from 'react'
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './auth/AuthProvider'
import { LoginPage } from './auth/LoginPage'
import { AppLayout } from './components/AppLayout'
import { SetupNeeded } from './components/SetupNeeded'
import { isConfigured } from './lib/supabase'
const DietMedsPage = lazy(() => import('./pages/DietMedsPage').then((m) => ({ default: m.DietMedsPage })))
const SummaryPage = lazy(() => import('./pages/SummaryPage').then((m) => ({ default: m.SummaryPage })))
const DocumentsPage = lazy(() => import('./pages/DocumentsPage').then((m) => ({ default: m.DocumentsPage })))
const HomePage = lazy(() => import('./pages/HomePage').then((m) => ({ default: m.HomePage })))
const LabsPage = lazy(() => import('./pages/LabsPage').then((m) => ({ default: m.LabsPage })))
const NotesPage = lazy(() => import('./pages/NotesPage').then((m) => ({ default: m.NotesPage })))
const ProfilePage = lazy(() => import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage })))
const ResearchPage = lazy(() => import('./pages/ResearchPage').then((m) => ({ default: m.ResearchPage })))

function Gate() {
  const { session, loading } = useAuth()
  if (loading)
    return (
      <Center mih="100vh">
        <Loader />
      </Center>
    )
  if (!session) return <LoginPage />
  return (
    <HashRouter>
      <Suspense
        fallback={
          <Center mih="100vh">
            <Loader />
          </Center>
        }
      >
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<HomePage />} />
          <Route path="documents" element={<DocumentsPage />} />
          <Route path="labs" element={<LabsPage />} />
          <Route path="care" element={<DietMedsPage />} />
          <Route path="summary" element={<SummaryPage />} />
          <Route path="notes" element={<NotesPage />} />
          <Route path="research" element={<ResearchPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
      </Suspense>
    </HashRouter>
  )
}

export default function App() {
  if (!isConfigured) return <SetupNeeded />
  return (
    <AuthProvider>
      <Gate />
    </AuthProvider>
  )
}
