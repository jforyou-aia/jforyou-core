import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { FullPageSpinner } from '@/components/FullPageSpinner'

export function AuthCallbackPage() {
  const navigate = useNavigate()

  useEffect(() => {
    const handleCallback = async () => {
      const { error } = await supabase.auth.exchangeCodeForSession(window.location.href)
      if (error) {
        console.error('[auth/callback] error exchanging code for session', error)
        navigate('/auth', { replace: true })
        return
      }
      navigate('/', { replace: true })
    }
    handleCallback()
  }, [navigate])

  return <FullPageSpinner label="Completing sign in" />
}
