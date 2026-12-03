import { useEffect, useState } from 'react'
import type { User } from '@iw/shared'
import { Navigate, Route, Routes } from 'react-router-dom'
import markUrl from '@iw/design/mark.svg'
import { api } from './api.ts'
import { Shell } from './components/Shell.tsx'
import { Login } from './pages/Login.tsx'
import { Home } from './pages/Home.tsx'
import { Content } from './pages/Content.tsx'
import { Studio } from './pages/Studio.tsx'
import { Schedule } from './pages/Schedule.tsx'
import { SettingsPage } from './pages/Settings.tsx'

export function App() {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api
      .me()
      .then(result => setUser(result.user))
      .catch(() => setUser(null))
      .finally(() => setLoading(false))
  }, [])

  if (loading) {
    return (
      <div className="app-splash">
        <img src={markUrl} alt="" />
        <b>灵感写手</b>
        <span>正在打开本地工作台…</span>
      </div>
    )
  }

  if (!user) {
    return <Login onLogin={setUser} />
  }

  return (
    <Routes>
      <Route element={<Shell user={user} />}>
        <Route path="/" element={<Home />} />
        <Route path="/content" element={<Content />} />
        <Route path="/studio/:itemId" element={<Studio />} />
        <Route path="/schedule" element={<Schedule />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/login" element={<Navigate to="/" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
