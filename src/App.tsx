import { Center, Loader } from '@mantine/core'
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './auth/AuthProvider'
import { LoginPage } from './auth/LoginPage'
import { AppLayout } from './components/AppLayout'
import { SetupNeeded } from './components/SetupNeeded'
import { lazyPage } from './lib/lazyPage'
import { isConfigured } from './lib/supabase'
const DietMedsPage = lazyPage(() => import('./pages/DietMedsPage').then((m) => m.DietMedsPage))
const SummaryPage = lazyPage(() => import('./pages/SummaryPage').then((m) => m.SummaryPage))
const DocumentsPage = lazyPage(() => import('./pages/DocumentsPage').then((m) => m.DocumentsPage))
const HomePage = lazyPage(() => import('./pages/HomePage').then((m) => m.HomePage))
const LabsPage = lazyPage(() => import('./pages/LabsPage').then((m) => m.LabsPage))
const NotesPage = lazyPage(() => import('./pages/NotesPage').then((m) => m.NotesPage))
const ProfilePage = lazyPage(() => import('./pages/ProfilePage').then((m) => m.ProfilePage))
const ResearchPage = lazyPage(() => import('./pages/ResearchPage').then((m) => m.ResearchPage))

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
