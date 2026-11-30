
import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from './lib/supabase'
import { getMyProfile } from './lib/profile'
import Dashboard from './dashboard/Dashboard'

type Mode = 'login' | 'cadastro' | 'recuperar'

export default function App() {
  const [mode, setMode] = useState<Mode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [nome, setNome] = useState('')
  const [loading, setLoading] = useState(false)
  const [checkingSession, setCheckingSession] = useState(true)
  const [message, setMessage] = useState('')
  const [user, setUser] = useState<any>(null)
  const [profile, setProfile] = useState<any>(null)
  const [profileLoading, setProfileLoading] = useState(false)

  // Verifica a sessão atual
  useEffect(() => {
    let mounted = true

    async function loadSession() {
      try {
        const { data, error } = await supabase.auth.getSession()

        if (!mounted) return

        if (error) {
          setMessage(error.message)
        }

        setUser(data.session?.user ?? null)
      } catch (error) {
        if (mounted) {
          setMessage(
            error instanceof Error
              ? error.message
              : 'Erro ao verificar sessão.',
          )
        }
      } finally {
        if (mounted) {
          setCheckingSession(false)
        }
      }
    }

    loadSession()

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null)
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [])

  // Busca o perfil do usuário
  useEffect(() => {
    let mounted = true

    async function loadProfile() {
      if (!user) {
        setProfile(null)
        setProfileLoading(false)
        return
      }

      setProfileLoading(true)
      setMessage('')

      try {
        const result = await getMyProfile()

        if (!mounted) return

        if (result.error) {
          setMessage(result.error)
          setProfile(null)
          return
        }

        console.log('PERFIL CARREGADO:', result.profile)
console.log('ROLE DO USUÁRIO:', result.profile?.role)

setProfile(result.profile)
      } catch (error) {
        if (!mounted) return

        console.error('Erro ao carregar perfil:', error)
        setProfile(null)
        setMessage('Não foi possível carregar seu perfil.')
      } finally {
        if (mounted) {
          setProfileLoading(false)
        }
      }
    }

    loadProfile()

    return () => {
      mounted = false
    }
  }, [user?.id])

  // Login, cadastro e recuperação de senha
  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setLoading(true)
    setMessage('')

    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        })

        if (error) throw error
      }

      if (mode === 'cadastro') {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              full_name: nome,
            },
          },
        })

        if (error) throw error

        setMessage(
          'Cadastro realizado! Verifique seu e-mail para confirmar sua conta.',
        )
      }

      if (mode === 'recuperar') {
        const { error } = await supabase.auth.resetPasswordForEmail(email)

        if (error) throw error

        setMessage('Link de recuperação enviado para seu e-mail!')
      }
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Ocorreu um erro ao processar sua solicitação.',
      )
    } finally {
      setLoading(false)
    }
  }

  // Encerrar sessão
  async function handleLogout() {
    setLoading(true)
    setMessage('')

    try {
      const { error } = await supabase.auth.signOut()

      if (error) throw error

      setUser(null)
      setProfile(null)
      setPassword('')
      setMode('login')
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Não foi possível sair da conta.',
      )
    } finally {
      setLoading(false)
    }
  }

  // Carregamento inicial
  if (checkingSession) {
    return (
      <main className="auth-container">
        <div className="auth-card">
          <h1>SaldoCerto</h1>
          <p>Verificando sua sessão...</p>
        </div>
      </main>
    )
  }

  // Usuário autenticado
  if (user) {
    if (profileLoading) {
      return (
        <main className="auth-container">
          <div className="auth-card">
            <h1>SaldoCerto</h1>
            <p>Carregando suas informações...</p>
          </div>
        </main>
      )
    }

    // Perfil não encontrado
    if (!profile) {
      return (
        <main className="auth-container">
          <section className="auth-card">
            <div className="brand">
              <div className="brand-icon">S</div>
              <div>
                <h1>SaldoCerto</h1>
                <span>Seu dinheiro. Suas decisões.</span>
              </div>
            </div>

            <div className="auth-message">
              <strong>Não foi possível carregar seu perfil.</strong>
              <p>{message || 'Tente novamente.'}</p>
            </div>

            <button
              type="button"
              className="submit-button"
              onClick={handleLogout}
              disabled={loading}
            >
              {loading ? 'Saindo...' : 'Sair da conta'}
            </button>
          </section>
        </main>
      )
    }

    // Painel financeiro central
    return (
  <Dashboard
    nome={profile.full_name || ''}
    onLogout={handleLogout}
    isAdmin={profile.role === 'admin'}
  />
)
  }

  // Textos das telas de autenticação
  const titles = {
    login: 'Bem-vindo de volta!',
    cadastro: 'Crie sua conta',
    recuperar: 'Recuperar senha',
  }

  const descriptions = {
    login: 'Organize seu dinheiro e tenha controle da sua vida financeira.',
    cadastro: 'Comece hoje a cuidar melhor do seu dinheiro.',
    recuperar: 'Informe seu e-mail para receber o link de recuperação.',
  }

  // Login, cadastro e recuperação
  return (
    <main className="auth-container">
      <section className="auth-card">
        <div className="brand">
          <div className="brand-icon">S</div>
          <div>
            <h1>SaldoCerto</h1>
            <span>Seu dinheiro. Suas decisões.</span>
          </div>
        </div>

        <div className="auth-header">
          <h2>{titles[mode]}</h2>
          <p>{descriptions[mode]}</p>
        </div>

        <form onSubmit={handleSubmit}>
          {mode === 'cadastro' && (
            <div className="field">
              <label>Nome completo</label>
              <input
                type="text"
                placeholder="Seu nome"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                required
              />
            </div>
          )}

          <div className="field">
            <label>E-mail</label>
            <input
              type="email"
              placeholder="seu@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          {mode !== 'recuperar' && (
            <div className="field">
              <label>Senha</label>
              <input
                type="password"
                placeholder="Digite sua senha"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={6}
                required
              />
            </div>
          )}

          {mode === 'login' && (
            <button
              type="button"
              className="forgot-password"
              onClick={() => {
                setMode('recuperar')
                setMessage('')
              }}
            >
              Esqueci minha senha
            </button>
          )}

          <button
            type="submit"
            className="submit-button"
            disabled={loading}
          >
            {loading
              ? 'Aguarde...'
              : mode === 'login'
                ? 'Entrar'
                : mode === 'cadastro'
                  ? 'Criar minha conta'
                  : 'Enviar link de recuperação'}
          </button>
        </form>

        {message && (
          <div className="auth-message">
            {message}
          </div>
        )}

        <div className="auth-footer">
          {mode === 'login' ? (
            <>
              Ainda não tem conta?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('cadastro')
                  setMessage('')
                }}
              >
                Criar conta
              </button>
            </>
          ) : (
            <>
              Já possui conta?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('login')
                  setMessage('')
                }}
              >
                Entrar
              </button>
            </>
          )}
        </div>

        {mode === 'recuperar' && (
          <button
            type="button"
            className="back-button"
            onClick={() => {
              setMode('login')
              setMessage('')
            }}
          >
            Voltar para o login
          </button>
        )}
      </section>

      <div className="auth-bottom">
        © 2026 SaldoCerto 2.0 · Controle financeiro inteligente
      </div>
    </main>
  )
}
