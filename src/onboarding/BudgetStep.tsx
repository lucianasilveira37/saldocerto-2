
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

type BudgetStepProps = {
  monthlyIncome: number
  onBack: () => void
  onContinue: () => void
}

export default function BudgetStep({
  monthlyIncome,
  onBack,
  onContinue,
}: BudgetStepProps) {
  const [percentage, setPercentage] = useState(60)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')

  const today = new Date()

  const periodKey = `${today.getFullYear()}-${String(
    today.getMonth() + 1
  ).padStart(2, '0')}`

  // O orçamento utiliza somente a renda efetivamente recebida.
  const receivedIncome = Math.max(Number(monthlyIncome) || 0, 0)

  const spendingLimit = receivedIncome * (percentage / 100)
  const protectedReserve = receivedIncome - spendingLimit

  const daysInMonth = new Date(
    today.getFullYear(),
    today.getMonth() + 1,
    0
  ).getDate()

  const dailyLimit = spendingLimit / daysInMonth

  const currency = (value: number) =>
    value.toLocaleString('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    })

  useEffect(() => {
    async function loadBudget() {
      setLoading(true)
      setMessage('')

      const { data: authData, error: authError } =
        await supabase.auth.getUser()

      if (authError || !authData.user) {
        setMessage('Não foi possível identificar sua conta.')
        setLoading(false)
        return
      }

      const { data, error } = await supabase
        .from('budgets')
        .select('spending_percentage')
        .eq('user_id', authData.user.id)
        .eq('period_key', periodKey)
        .maybeSingle()

      if (error) {
        console.error('Erro ao carregar orçamento:', error)
        setMessage('Não foi possível carregar seu orçamento atual.')
      } else if (data) {
        setPercentage(Number(data.spending_percentage))
      }

      setLoading(false)
    }

    loadBudget()
  }, [periodKey])

  async function handleSave() {
    setMessage('')

    if (receivedIncome <= 0) {
      setMessage(
        'Você ainda não possui renda recebida neste período. Confirme um recebimento antes de configurar seu orçamento.'
      )
      return
    }

    if (percentage < 1 || percentage > 100) {
      setMessage('Escolha um percentual entre 1% e 100%.')
      return
    }

    setSaving(true)

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser()

      if (authError || !authData.user) {
        throw new Error(
          'Faça login novamente para salvar seu orçamento.'
        )
      }

      // Atualiza a renda diretamente no banco para evitar
      // salvar um valor desatualizado recebido pelo componente.
      const { data: occurrences, error: occurrencesError } =
        await supabase
          .from('income_occurrences')
          .select('amount, is_received')
          .eq('user_id', authData.user.id)
          .eq('period_key', periodKey)

      if (occurrencesError) {
        throw occurrencesError
      }

      const currentReceivedIncome = (occurrences || [])
        .filter((item) => item.is_received)
        .reduce(
          (total, item) => total + Number(item.amount),
          0
        )

      if (currentReceivedIncome <= 0) {
        throw new Error(
          'Nenhuma renda foi confirmada como recebida neste período.'
        )
      }

      const currentSpendingLimit =
        currentReceivedIncome * (percentage / 100)

      const currentProtectedReserve =
        currentReceivedIncome - currentSpendingLimit

      const { error: saveError } = await supabase
        .from('budgets')
        .upsert(
          {
            user_id: authData.user.id,
            period_key: periodKey,
            monthly_income: currentReceivedIncome,
            spending_percentage: percentage,
            spending_limit: currentSpendingLimit,
            protected_reserve: currentProtectedReserve,
            updated_at: new Date().toISOString(),
          },
          {
            onConflict: 'user_id,period_key',
          }
        )

      if (saveError) {
        throw saveError
      }

      setMessage('Orçamento salvo com sucesso!')
      onContinue()
    } catch (err) {
      console.error('Erro ao salvar orçamento:', err)

      setMessage(
        err instanceof Error
          ? err.message
          : 'Não foi possível salvar seu orçamento. Tente novamente.'
      )
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="budget-loading">
        <div className="budget-spinner" />
        <p>Carregando seu planejamento financeiro...</p>
      </div>
    )
  }

  return (
    <main className="budget-page">
      <header className="budget-heading">
        <div>
          <span className="budget-eyebrow">
            PLANEJAMENTO FINANCEIRO
          </span>
          <h1>Meu orçamento</h1>
          <p>
            Organize seus gastos e defina quanto da sua renda poderá utilizar.
          </p>
        </div>

        <div className="budget-month">
          <span>Período</span>
          <strong>
            {today.toLocaleDateString('pt-BR', {
              month: 'long',
              year: 'numeric',
            })}
          </strong>
        </div>
      </header>

      <section className="budget-income-card">
        <div>
          <span>Renda efetivamente recebida</span>
          <strong>{currency(receivedIncome)}</strong>
          <small>
            Somente valores confirmados como recebidos neste mês
          </small>
        </div>

        <div className="budget-income-icon">R$</div>
      </section>

      <section className="budget-config-card">
        <div className="budget-section-heading">
          <div>
            <span className="budget-eyebrow">
              CONFIGURAÇÃO
            </span>
            <h2>Quanto você deseja gastar?</h2>
            <p>
              Ajuste o percentual da renda recebida que poderá ser utilizado.
            </p>
          </div>

          <div className="budget-percentage">
            {percentage}%
          </div>
        </div>

        <input
          className="budget-range"
          type="range"
          min="1"
          max="100"
          value={percentage}
          style={{
            background: `linear-gradient(to right, #2563eb ${percentage}%, #e5e7eb ${percentage}%)`,
          }}
          onChange={(event) =>
            setPercentage(Number(event.target.value))
          }
        />

        <div className="budget-range-labels">
          <span>1% da renda</span>
          <span>100% da renda</span>
        </div>

        <div className="budget-tip">
          <span>💡</span>
          <p>
            Quanto menor o percentual de gastos, maior será o valor protegido
            para suas prioridades financeiras.
          </p>
        </div>
      </section>

      <section className="budget-results">
        <div className="budget-result-card budget-spending">
          <div className="budget-result-top">
            <span>Limite mensal para gastar</span>
            <span className="budget-result-icon">↗</span>
          </div>

          <strong>{currency(spendingLimit)}</strong>

          <small>{percentage}% da renda recebida</small>
        </div>

        <div className="budget-result-card budget-protected">
          <div className="budget-result-top">
            <span>Valor protegido</span>
            <span className="budget-result-icon">✓</span>
          </div>

          <strong>{currency(protectedReserve)}</strong>

          <small>
            {100 - percentage}% da renda preservada
          </small>
        </div>

        <div className="budget-result-card budget-daily">
          <div className="budget-result-top">
            <span>Limite diário inicial</span>
            <span className="budget-result-icon">◷</span>
          </div>

          <strong>{currency(dailyLimit)}</strong>

          <small>Referência diária para este mês</small>
        </div>
      </section>

      <section className="budget-visual-card">
        <div className="budget-section-heading">
          <div>
            <h2>Distribuição da sua renda</h2>
            <p>
              Veja como sua renda recebida está dividida.
            </p>
          </div>
        </div>

        <div className="budget-bar">
          <div
            className="budget-bar-spending"
            style={{ width: `${percentage}%` }}
          />

          <div
            className="budget-bar-protected"
            style={{ width: `${100 - percentage}%` }}
          />
        </div>

        <div className="budget-legend">
          <div>
            <span className="budget-dot budget-dot-spending" />
            <span>Disponível para gastos</span>
            <strong>{percentage}%</strong>
          </div>

          <div>
            <span className="budget-dot budget-dot-protected" />
            <span>Valor protegido</span>
            <strong>{100 - percentage}%</strong>
          </div>
        </div>
      </section>

      {message && (
        <div className="budget-message" role="alert">
          {message}
        </div>
      )}

      {receivedIncome <= 0 && (
        <div className="budget-message" role="alert">
          Não há renda recebida neste período. Confirme um recebimento em
          Minhas Rendas antes de configurar seu orçamento.
        </div>
      )}

      <footer className="budget-actions">
        <button
          type="button"
          className="budget-back-button"
          onClick={onBack}
        >
          Voltar
        </button>

        <button
          type="button"
          className="budget-save-button"
          onClick={handleSave}
          disabled={saving || receivedIncome <= 0}
        >
          {saving
            ? 'Salvando orçamento...'
            : 'Salvar meu orçamento'}
        </button>
      </footer>
    </main>
  )
}
