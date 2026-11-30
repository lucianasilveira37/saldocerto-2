
import { supabase } from './supabase'

export async function getMyProfile() {
  const { data: authData } = await supabase.auth.getUser()

  const user = authData.user

  if (!user) {
    return { profile: null, error: 'Usuário não autenticado.' }
  }

  const { data, error } = await supabase
    .from('profiles')
    .select(`
      id,
      full_name,
      email,
      role,
      access_status,
      plan_type,
      trial_started_at,
      trial_ends_at,
      onboarding_completed,
      subscription_status,
      subscription_started_at,
      subscription_due_date,
      last_payment_at
    `)
    .eq('id', user.id)
    .maybeSingle()

  if (error) {
    return { profile: null, error: error.message }
  }

  if (!data) {
    return {
      profile: null,
      error: 'Perfil não encontrado.',
    }
  }

  return { profile: data, error: null }
}
