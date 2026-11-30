
import { useEffect, useState } from 'react'
import {
  RefreshCw,
  CheckCircle2,
  Clock,
  Users,
  CreditCard,
  AlertCircle,
  Lock,
  Unlock,
} from 'lucide-react'
import { supabase } from '../lib/supabase'

interface ClientProfile {
  id: string
  full_name: string
  email: string
  role: string
  access_status: string | null
  subscription_status: string | null
  subscription_started_at: string | null
  subscription_due_date: string | null
  last_payment_at: string | null
}

interface Payment {
  id: string
  user_id: string
  amount: number
  payment_method: string | null
  status: string
  created_at: string
  paid_at: string | null
}

const currency = (value: number) =>
  value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  })

const formatDate = (value: string | null) => {
  if (!value) return '—'

  return new Date(value).toLocaleDateString('pt-BR')
}

export default function AdminSubscriptions() {
  const [clients, setClients] = useState<ClientProfile[]>([])
  const [payments, setPayments] = useState<Payment[]>([])
  const [loading, setLoading] = useState(true)
  const [approving, setApproving] = useState<string | null>(null)
  const [changingAccess, setChangingAccess] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    loadData()
  }, [])

  async function loadData() {
    setLoading(true)
    setError('')

    try {
      const [clientsResult, paymentsResult] = await Promise.all([
        supabase
          .from('profiles')
          .select(`
            id,
            full_name,
            email,
            role,
            access_status,
            subscription_status,
            subscription_started_at,
            subscription_due_date,
            last_payment_at
          `)
          .order('created_at', { ascending: false }),

        supabase
          .from('payments')
          .select(`
            id,
            user_id,
            amount,
            payment_method,
            status,
            created_at,
            paid_at
          `)
          .order('created_at', { ascending: false }),
      ])

      if (clientsResult.error) throw clientsResult.error
      if (paymentsResult.error) throw paymentsResult.error

      setClients(clientsResult.data || [])
      setPayments(paymentsResult.data || [])
    } catch (err) {
      console.error('Erro ao carregar assinaturas:', err)

      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível carregar os dados.',
      )
    } finally {
      setLoading(false)
    }
  }

  async function approvePayment(paymentId: string) {
    const confirmed = window.confirm(
      'Confirma que recebeu o PIX de R$ 49,99 e deseja liberar a assinatura por 12 meses?',
    )

    if (!confirmed) return

    setApproving(paymentId)
    setError('')
    setSuccess('')

    try {
      const { error } = await supabase.rpc(
        'approve_subscription_payment',
        {
          p_payment_id: paymentId,
        },
      )

      if (error) throw error

      setSuccess(
        'Pagamento aprovado! Assinatura liberada por 12 meses.',
      )

      await loadData()
    } catch (err) {
      console.error('Erro ao aprovar pagamento:', err)

      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível aprovar o pagamento.',
      )
    } finally {
      setApproving(null)
    }
  }

  async function manageAccess(client: ClientProfile) {
    const isSuspended = client.access_status === 'suspended'
    const action = isSuspended ? 'reactivate' : 'suspend'

    const message = isSuspended
      ? `Deseja reativar o acesso de ${client.full_name || client.email}?\n\nA reativação só será permitida se o cliente possuir uma assinatura ou período de teste válido.`
      : `Deseja realmente suspender o acesso de ${client.full_name || client.email}?\n\nO cliente ficará impedido de acessar o aplicativo quando a verificação de bloqueio estiver implementada, mas os dados e pagamentos serão preservados.`

    const confirmed = window.confirm(message)

    if (!confirmed) return

    setChangingAccess(client.id)
    setError('')
    setSuccess('')

    try {
      const { data, error } = await supabase.rpc(
        'admin_manage_client_access',
        {
          p_user_id: client.id,
          p_action: action,
        },
      )

      if (error) throw error

      setSuccess(
        isSuspended
          ? 'Acesso reativado com sucesso!'
          : 'Acesso suspenso com sucesso!',
      )

      await loadData()
    } catch (err) {
      console.error('Erro ao alterar acesso:', err)

      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível alterar o acesso do cliente.',
      )
    } finally {
      setChangingAccess(null)
    }
  }

  const pendingPayments = payments.filter(
    (payment) => payment.status === 'pending',
  )

  const approvedPayments = payments.filter(
    (payment) => payment.status === 'approved',
  )

  const activeClients = clients.filter(
    (client) =>
      client.subscription_status === 'active' &&
      client.access_status !== 'suspended',
  )

  const suspendedClients = clients.filter(
    (client) =>
      client.role !== 'admin' &&
      client.access_status === 'suspended',
  )

  const getClientName = (userId: string) => {
    const client = clients.find((item) => item.id === userId)

    return client?.full_name || 'Cliente não encontrado'
  }

  const getClientEmail = (userId: string) => {
    const client = clients.find((item) => item.id === userId)

    return client?.email || ''
  }

  if (loading) {
    return (
      <section className="dashboard-panel">
        <div className="dashboard-loading-spinner" />
        <p>Carregando assinaturas...</p>
      </section>
    )
  }

  return (
    <section className="admin-subscriptions">
      <header className="admin-subscriptions-header">
        <div>
          <span className="dashboard-panel-eyebrow">
            ADMINISTRAÇÃO
          </span>
          <h2>Assinaturas</h2>
          <p>
            Gerencie clientes, pagamentos e assinaturas anuais.
          </p>
        </div>

        <button
          type="button"
          className="dashboard-refresh"
          onClick={loadData}
          disabled={loading}
        >
          <RefreshCw size={16} />
          Atualizar
        </button>
      </header>

      {error && (
        <div className="dashboard-error" role="alert">
          <AlertCircle size={18} />
          {error}
        </div>
      )}

      {success && (
        <div className="dashboard-budget-alert safe">
          <CheckCircle2 size={18} />
          {success}
        </div>
      )}

      <div className="admin-subscriptions-metrics">
        <article className="dashboard-modern-metric">
          <span>Clientes cadastrados</span>
          <Users size={20} />
          <strong>
            {clients.filter((c) => c.role !== 'admin').length}
          </strong>
        </article>

        <article className="dashboard-modern-metric income">
          <span>Assinaturas ativas</span>
          <CheckCircle2 size={20} />
          <strong>{activeClients.length}</strong>
        </article>

        <article className="dashboard-modern-metric expense">
          <span>PIX pendentes</span>
          <Clock size={20} />
          <strong>{pendingPayments.length}</strong>
        </article>

        <article className="dashboard-modern-metric reserve">
          <span>Pagamentos aprovados</span>
          <CreditCard size={20} />
          <strong>{approvedPayments.length}</strong>
        </article>

        <article className="dashboard-modern-metric expense">
          <span>Clientes suspensos</span>
          <Lock size={20} />
          <strong>{suspendedClients.length}</strong>
        </article>
      </div>

      <section className="dashboard-panel admin-pending-payments">
        <div className="dashboard-panel-heading">
          <div>
            <span className="dashboard-panel-eyebrow">
              AGUARDANDO CONFERÊNCIA
            </span>
            <h2>Pagamentos PIX pendentes</h2>
          </div>
        </div>

        {pendingPayments.length === 0 ? (
          <p className="dashboard-panel-empty">
            Nenhum pagamento aguardando aprovação.
          </p>
        ) : (
          <div className="admin-payment-list">
            {pendingPayments.map((payment) => (
              <article
                key={payment.id}
                className="admin-payment-card"
              >
                <div className="admin-payment-info">
                  <strong>{getClientName(payment.user_id)}</strong>

                  <small>
                    {getClientEmail(payment.user_id)}
                  </small>

                  <span>
                    Solicitado em {formatDate(payment.created_at)}
                  </span>

                  <span>
                    Método: {payment.payment_method?.toUpperCase() || '—'}
                  </span>
                </div>

                <div className="admin-payment-value">
                  <strong>{currency(Number(payment.amount))}</strong>

                  <span className="dashboard-status-pill warning">
                    Pendente
                  </span>
                </div>

                <button
                  type="button"
                  className="submit-button"
                  onClick={() => approvePayment(payment.id)}
                  disabled={approving !== null || changingAccess !== null}
                >
                  {approving === payment.id
                    ? 'Aprovando...'
                    : 'Confirmar PIX e ativar'}
                </button>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="dashboard-panel admin-client-list">
        <div className="dashboard-panel-heading">
          <div>
            <span className="dashboard-panel-eyebrow">
              CLIENTES
            </span>
            <h2>Lista de assinantes</h2>
          </div>
        </div>

        <div className="admin-client-list-content">
          {clients
            .filter((client) => client.role !== 'admin')
            .map((client) => {
              const isSuspended =
                client.access_status === 'suspended'

              const isChanging =
                changingAccess === client.id

              return (
                <article
                  key={client.id}
                  className="admin-client-card"
                >
                  <div className="admin-client-info">
                    <strong>
                      {client.full_name || 'Sem nome'}
                    </strong>

                    <small>{client.email}</small>
                  </div>

                  <div className="admin-client-status">
                    <span
                      className={`dashboard-status-pill ${
                        client.subscription_status === 'active'
                          ? 'safe'
                          : client.subscription_status === 'trial'
                            ? 'attention'
                            : 'warning'
                      }`}
                    >
                      Assinatura:{' '}
                      {client.subscription_status || 'Sem assinatura'}
                    </span>

                    <span
                      className={`dashboard-status-pill ${
                        isSuspended ? 'warning' : 'safe'
                      }`}
                    >
                      Acesso:{' '}
                      {isSuspended ? 'Suspenso' : 'Ativo'}
                    </span>

                    <small>
                      Vencimento:{' '}
                      {formatDate(client.subscription_due_date)}
                    </small>

                    <small>
                      Último pagamento:{' '}
                      {formatDate(client.last_payment_at)}
                    </small>
                  </div>

                  <button
                    type="button"
                    className={
                      isSuspended
                        ? 'submit-button'
                        : 'dashboard-refresh'
                    }
                    onClick={() => manageAccess(client)}
                    disabled={
                      changingAccess !== null ||
                      approving !== null
                    }
                  >
                    {isChanging ? (
                      'Processando...'
                    ) : isSuspended ? (
                      <>
                        <Unlock size={16} />
                        Reativar acesso
                      </>
                    ) : (
                      <>
                        <Lock size={16} />
                        Suspender acesso
                      </>
                    )}
                  </button>
                </article>
              )
            })}
        </div>
      </section>
    </section>
  )
}
