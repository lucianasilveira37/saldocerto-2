
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import {
  Plus,
  Pencil,
  Trash2,
  Power,
  Wallet,
  CalendarDays,
  X,
  CheckCircle2,
  Clock,
  RotateCcw,
} from 'lucide-react'

type Frequency = 'weekly' | 'biweekly' | 'monthly' | 'yearly'

interface IncomeSource {
  id?: string
  name: string
  amount: string
  frequency: Frequency
  receive_day: string
  is_active: boolean
}

interface IncomeOccurrence {
  id: string
  income_source_id: string | null
  name: string
  amount: number
  expected_date: string
  received_date: string | null
  is_received: boolean
  period_key: string
}

interface IncomeStepProps {
  onContinue: (monthlyIncome: number) => void
  onBack: () => void
  onDataChanged: () => Promise<void>
}

const frequencies: { value: Frequency; label: string }[] = [
  { value: 'weekly', label: 'Semanal' },
  { value: 'biweekly', label: 'Quinzenal' },
  { value: 'monthly', label: 'Mensal' },
  { value: 'yearly', label: 'Anual' },
]

function getLocalDate() {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')

  return `${year}-${month}-${day}`
}

function getCurrentPeriod() {
  return getLocalDate().slice(0, 7)
}

function calculateMonthlyIncome(source: IncomeSource) {
  const amount = Number(source.amount)

  if (!Number.isFinite(amount) || amount <= 0) return 0

  switch (source.frequency) {
    case 'weekly':
      return amount * 52 / 12
    case 'biweekly':
      return amount * 26 / 12
    case 'monthly':
      return amount
    case 'yearly':
      return amount / 12
  }
}

const currency = (value: number) =>
  value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  })

function formatDate(date: string) {
  if (!date) return ''

  const [year, month, day] = date.slice(0, 10).split('-')
  return `${day}/${month}/${year}`
}

export default function IncomeStep({
  onContinue,
  onBack,
  onDataChanged,
}: IncomeStepProps) {
  const [sources, setSources] = useState<IncomeSource[]>([])
  const [occurrences, setOccurrences] = useState<IncomeOccurrence[]>([])
  const [periodKey, setPeriodKey] = useState(getCurrentPeriod())

  const [loading, setLoading] = useState(true)
  const [loadingOccurrences, setLoadingOccurrences] = useState(false)
  const [saving, setSaving] = useState(false)
  const [updatingOccurrence, setUpdatingOccurrence] = useState<string | null>(null)

  const [message, setMessage] = useState('')
  const [messageType, setMessageType] = useState<'success' | 'error'>('success')

  const [editingId, setEditingId] = useState<string | null>(null)
  const [formOpen, setFormOpen] = useState(false)

  const [name, setName] = useState('')
  const [amount, setAmount] = useState('')
  const [frequency, setFrequency] = useState<Frequency>('monthly')
  const [receiveDay, setReceiveDay] = useState('')

  async function loadOccurrences(period: string, generate = false) {
    setLoadingOccurrences(true)

    try {
      if (generate && period >= getCurrentPeriod()) {
        const { error: generationError } = await supabase.rpc(
          'generate_income_occurrences_for_period',
          { p_period_key: period }
        )

        if (generationError) throw generationError
      }

      const { data, error } = await supabase
        .from('income_occurrences')
        .select(
          'id, income_source_id, name, amount, expected_date, received_date, is_received, period_key'
        )
        .eq('period_key', period)
        .order('expected_date', { ascending: true })

      if (error) throw error

      setOccurrences(
        (data || []).map((item) => ({
          ...item,
          amount: Number(item.amount),
        }))
      )
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Não foi possível carregar as previsões de recebimento.'
      )
      setMessageType('error')
    } finally {
      setLoadingOccurrences(false)
    }
  }

  useEffect(() => {
    let mounted = true

    async function loadSources() {
      try {
        const { data, error } = await supabase
          .from('income_sources')
          .select('id, name, amount, frequency, receive_day, is_active')
          .order('created_at', { ascending: true })

        if (error) throw error

        if (mounted) {
          setSources(
            (data || []).map((item) => ({
              id: item.id,
              name: item.name,
              amount: String(item.amount),
              frequency: item.frequency,
              receive_day: item.receive_day ? String(item.receive_day) : '',
              is_active: item.is_active,
            }))
          )
        }
      } catch (error) {
        if (mounted) {
          setMessage(
            error instanceof Error
              ? error.message
              : 'Não foi possível carregar suas rendas.'
          )
          setMessageType('error')
        }
      } finally {
        if (mounted) setLoading(false)
      }
    }

    loadSources()
    loadOccurrences(periodKey, true)

    return () => {
      mounted = false
    }
  }, [])

  const activeSources = sources.filter((source) => source.is_active)

  const monthlyIncome = activeSources.reduce(
    (total, source) => total + calculateMonthlyIncome(source),
    0
  )

  const totalRegistered = sources.length

  const totalExpected = occurrences.reduce(
    (total, item) => total + item.amount,
    0
  )

  const totalReceived = occurrences
    .filter((item) => item.is_received)
    .reduce((total, item) => total + item.amount, 0)

  const totalPending = occurrences
    .filter((item) => !item.is_received)
    .reduce((total, item) => total + item.amount, 0)

  function clearForm() {
    setName('')
    setAmount('')
    setFrequency('monthly')
    setReceiveDay('')
    setEditingId(null)
    setFormOpen(false)
  }

  function openNewForm() {
    clearForm()
    setMessage('')
    setFormOpen(true)
  }

  function handleEdit(source: IncomeSource) {
  setName(source.name)
  setAmount(source.amount)
  setFrequency(source.frequency)
  setReceiveDay(source.receive_day)

  setEditingId(source.id || null)

  setMessage('')
  setFormOpen(true)

  window.scrollTo({
    top: 0,
    behavior: 'smooth',
  })
}

  async function handleSave() {
    setMessage('')

    const parsedAmount = Number(amount.replace(',', '.'))
    const parsedDay = receiveDay ? Number(receiveDay) : null

    if (!name.trim()) {
      setMessage('Informe o nome da fonte de renda.')
      setMessageType('error')
      return
    }

    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setMessage('Informe um valor válido para a renda.')
      setMessageType('error')
      return
    }

    if (
      parsedDay !== null &&
      (!Number.isInteger(parsedDay) || parsedDay < 1 || parsedDay > 31)
    ) {
      setMessage('O dia de recebimento deve estar entre 1 e 31.')
      setMessageType('error')
      return
    }

    setSaving(true)

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser()

      if (authError) throw authError

      const user = authData.user

      if (!user) {
        throw new Error('Sua sessão expirou. Faça login novamente.')
      }

      const existingSource = sources.find((item) => item.id === editingId)

      const payload = {
        user_id: user.id,
        name: name.trim(),
        amount: parsedAmount,
        frequency,
        receive_day: parsedDay,
        is_active: existingSource ? existingSource.is_active : true,
      }

      if (editingId) {
        const { error } = await supabase
          .from('income_sources')
          .update(payload)
          .eq('id', editingId)

        if (error) throw error
      } else {
        const { error } = await supabase
          .from('income_sources')
          .insert(payload)

        if (error) throw error
      }

      const { data, error } = await supabase
        .from('income_sources')
        .select('id, name, amount, frequency, receive_day, is_active')
        .order('created_at', { ascending: true })

      if (error) throw error

      setSources(
        (data || []).map((item) => ({
          id: item.id,
          name: item.name,
          amount: String(item.amount),
          frequency: item.frequency,
          receive_day: item.receive_day ? String(item.receive_day) : '',
          is_active: item.is_active,
        }))
      )

      clearForm()
      setMessage('Fonte de renda salva com sucesso!')
      setMessageType('success')
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Não foi possível salvar a fonte de renda.'
      )
      setMessageType('error')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(id: string) {
    const confirmed = window.confirm(
      'Deseja realmente excluir esta fonte de renda?'
    )

    if (!confirmed) return

    setMessage('')

    try {
      const { error } = await supabase
        .from('income_sources')
        .delete()
        .eq('id', id)

      if (error) throw error

      setSources((current) =>
        current.filter((source) => source.id !== id)
      )

      if (editingId === id) clearForm()

      setMessage('Fonte de renda excluída com sucesso.')
      setMessageType('success')
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Não foi possível excluir a renda.'
      )
      setMessageType('error')
    }
  }

  async function handleToggle(source: IncomeSource) {
    if (!source.id) return

    setMessage('')

    try {
      const { error } = await supabase
        .from('income_sources')
        .update({ is_active: !source.is_active })
        .eq('id', source.id)

      if (error) throw error

      setSources((current) =>
        current.map((item) =>
          item.id === source.id
            ? { ...item, is_active: !item.is_active }
            : item
        )
      )

      setMessage(
        source.is_active
          ? 'Fonte de renda desativada.'
          : 'Fonte de renda ativada.'
      )
      setMessageType('success')
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Não foi possível atualizar a renda.'
      )
      setMessageType('error')
    }
  }

  // Recalcula e salva o orçamento do período da ocorrência.
  async function syncBudgetForPeriod(period: string, userId: string) {
    const { data: occurrenceData, error: occurrenceError } = await supabase
      .from('income_occurrences')
      .select('amount, is_received')
      .eq('user_id', userId)
      .eq('period_key', period)

    if (occurrenceError) throw occurrenceError

    const receivedIncome = (occurrenceData || [])
      .filter((item) => item.is_received)
      .reduce(
        (total, item) => total + Number(item.amount),
        0
      )

    const { data: budgetData, error: budgetError } = await supabase
      .from('budgets')
      .select('spending_percentage')
      .eq('user_id', userId)
      .eq('period_key', period)
      .maybeSingle()

    if (budgetError) throw budgetError

    // Preserva o percentual já configurado.
    // Se não houver orçamento, começa com 60%.
    const percentage = budgetData
      ? Number(budgetData.spending_percentage)
      : 60

    const spendingLimit = receivedIncome * percentage / 100
    const protectedReserve = receivedIncome - spendingLimit

    // Cria ou atualiza o orçamento do período.
    const { error: saveError } = await supabase
      .from('budgets')
      .upsert(
        {
          user_id: userId,
          period_key: period,
          monthly_income: receivedIncome,
          spending_percentage: percentage,
          spending_limit: spendingLimit,
          protected_reserve: protectedReserve,
          updated_at: new Date().toISOString(),
        },
        {
          onConflict: 'user_id,period_key',
        }
      )

    if (saveError) throw saveError
  }

  async function handleOccurrenceToggle(item: IncomeOccurrence) {
    setUpdatingOccurrence(item.id)
    setMessage('')

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser()

      if (authError) throw authError

      const user = authData.user

      if (!user) {
        throw new Error('Sua sessão expirou. Faça login novamente.')
      }

      const nextReceived = !item.is_received
      const receivedDate = nextReceived ? getLocalDate() : null

      const { error } = await supabase
        .from('income_occurrences')
        .update({
          is_received: nextReceived,
          received_date: receivedDate,
        })
        .eq('id', item.id)
        .eq('user_id', user.id)

      if (error) throw error

      // Atualiza a lista de recebimentos.
      setOccurrences((current) =>
        current.map((occurrence) =>
          occurrence.id === item.id
            ? {
                ...occurrence,
                is_received: nextReceived,
                received_date: receivedDate,
              }
            : occurrence
        )
      )

      // Atualiza o orçamento salvo no Supabase.
      await syncBudgetForPeriod(item.period_key, user.id)

      // Atualiza os indicadores do Dashboard.
      await onDataChanged()

      setMessage(
        nextReceived
          ? `Recebimento de ${item.name} confirmado! Orçamento e Visão Geral atualizados.`
          : `Confirmação do recebimento de ${item.name} desfeita. Orçamento e Visão Geral atualizados.`
      )
      setMessageType('success')
    } catch (error) {
      console.error('Erro ao atualizar recebimento e orçamento:', error)

      setMessage(
        error instanceof Error
          ? error.message
          : 'Não foi possível atualizar o recebimento e o orçamento.'
      )
      setMessageType('error')

      await loadOccurrences(item.period_key)
    } finally {
      setUpdatingOccurrence(null)
    }
  }

  if (loading) {
    return (
      <div className="income-loading">
        <div className="income-spinner" />
        <p>Carregando suas fontes de renda...</p>
      </div>
    )
  }

  return (
    <main className="income-page">
      <header className="income-page-heading">
        <div>
          <span className="income-eyebrow">CONTROLE FINANCEIRO</span>
          <h1>Minhas rendas</h1>
          <p>Gerencie tudo o que você recebe e acompanhe sua renda mensal.</p>
        </div>

        <button
          type="button"
          className="income-add-button"
          onClick={openNewForm}
        >
          <Plus size={18} />
          Adicionar renda
        </button>
      </header>

      <section className="income-overview">
        <div className="income-overview-icon">
          <Wallet size={25} />
        </div>
        <div>
          <span>Renda mensal estimada</span>
          <strong>{currency(monthlyIncome)}</strong>
          <small>Considerando somente as fontes ativas</small>
        </div>
      </section>

      <section className="income-stat-grid">
        <div className="income-stat-card">
          <span>Fontes cadastradas</span>
          <strong>{totalRegistered}</strong>
          <small>Registros no sistema</small>
        </div>

        <div className="income-stat-card">
          <span>Fontes ativas</span>
          <strong>{activeSources.length}</strong>
          <small>Contabilizadas no orçamento</small>
        </div>

        <div className="income-stat-card">
          <span>Fontes desativadas</span>
          <strong>{totalRegistered - activeSources.length}</strong>
          <small>Não entram na renda mensal</small>
        </div>
      </section>

      {message && (
        <div
          className={`income-feedback ${messageType}`}
          role="status"
        >
          {message}
        </div>
      )}

      <section className="income-list-card">
        <div className="income-list-heading">
          <div>
            <h2>Previsões de recebimento</h2>
            <p>Confirme cada recebimento individualmente.</p>
          </div>
          <CalendarDays size={22} />
        </div>

        <div className="income-field">
          <label htmlFor="income-period">Mês das previsões</label>
          <input
            id="income-period"
            type="month"
            value={periodKey}
            onChange={(event) => {
              const nextPeriod = event.target.value
              setPeriodKey(nextPeriod)
              loadOccurrences(nextPeriod)
            }}
          />
        </div>

        <button
          type="button"
          className="income-save-button"
          onClick={() => loadOccurrences(periodKey, true)}
          disabled={loadingOccurrences}
        >
          {loadingOccurrences ? 'Atualizando...' : 'Atualizar previsões'}
        </button>

        <section className="income-stat-grid">
          <div className="income-stat-card">
            <span>Total previsto</span>
            <strong>{currency(totalExpected)}</strong>
          </div>

          <div className="income-stat-card">
            <span>Já recebido</span>
            <strong>{currency(totalReceived)}</strong>
          </div>

          <div className="income-stat-card">
            <span>Pendente</span>
            <strong>{currency(totalPending)}</strong>
          </div>
        </section>

        {loadingOccurrences ? (
          <p>Carregando previsões...</p>
        ) : occurrences.length === 0 ? (
          <div className="income-empty">
            <CalendarDays size={28} />
            <strong>Nenhuma previsão encontrada</strong>
            <p>
              Não existem recebimentos previstos para este mês.
              Verifique se suas fontes de renda estão ativas.
            </p>
          </div>
        ) : (
          <div className="income-table">
            {occurrences.map((item) => (
              <article className="income-source-row" key={item.id}>
                <div className="income-source-symbol">
                  {item.is_received ? (
                    <CheckCircle2 size={21} />
                  ) : (
                    <Clock size={21} />
                  )}
                </div>

                <div className="income-source-main">
                  <strong>{item.name}</strong>
                  <span>
                    Previsto para {formatDate(item.expected_date)}
                  </span>
                  {item.received_date && (
                    <small>
                      Recebido em {formatDate(item.received_date)}
                    </small>
                  )}
                </div>

                <div className="income-source-value">
                  <strong>{currency(item.amount)}</strong>
                  <span>
                    {item.is_received
                      ? 'Recebimento confirmado'
                      : 'Aguardando recebimento'}
                  </span>
                </div>

                {item.is_received ? (
                  <button
                    type="button"
                    className="income-cancel-button"
                    onClick={() => handleOccurrenceToggle(item)}
                    disabled={updatingOccurrence === item.id}
                  >
                    <RotateCcw size={16} />
                    {updatingOccurrence === item.id
                      ? 'Atualizando...'
                      : 'Desfazer'}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="income-save-button"
                    onClick={() => handleOccurrenceToggle(item)}
                    disabled={updatingOccurrence === item.id}
                  >
                    <CheckCircle2 size={16} />
                    {updatingOccurrence === item.id
                      ? 'Salvando...'
                      : 'Recebido'}
                  </button>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      {formOpen && (
        <section className="income-form-card">
          <div className="income-form-heading">
            <div>
              <span className="income-eyebrow">
                {editingId ? 'ATUALIZAÇÃO' : 'NOVO CADASTRO'}
              </span>
              <h2>
                {editingId
                  ? 'Editar fonte de renda'
                  : 'Adicionar fonte de renda'}
              </h2>
            </div>

            <button
              type="button"
              className="income-close-button"
              onClick={clearForm}
              aria-label="Fechar formulário"
            >
              <X size={20} />
            </button>
          </div>

          <div className="income-form-grid">
            <div className="income-field income-field-full">
              <label htmlFor="income-name">Nome da fonte de renda</label>
              <input
                id="income-name"
                type="text"
                placeholder="Ex.: Salário, aluguel, trabalho extra"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div className="income-field">
              <label htmlFor="income-amount">Valor recebido (R$)</label>
              <input
                id="income-amount"
                type="number"
                min="0.01"
                step="0.01"
                placeholder="Ex.: 2500,00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>

            <div className="income-field">
              <label htmlFor="income-frequency">Frequência</label>
              <select
                id="income-frequency"
                value={frequency}
                onChange={(e) =>
                  setFrequency(e.target.value as Frequency)
                }
              >
                {frequencies.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="income-field">
              <label htmlFor="income-day">Dia do recebimento</label>
              <input
                id="income-day"
                type="number"
                min="1"
                max="31"
                placeholder="Ex.: 05"
                value={receiveDay}
                onChange={(e) => setReceiveDay(e.target.value)}
              />
            </div>
          </div>

          <div className="income-form-actions">
            <button
              type="button"
              className="income-cancel-button"
              onClick={clearForm}
            >
              Cancelar
            </button>

            <button
              type="button"
              className="income-save-button"
              onClick={handleSave}
              disabled={saving}
            >
              {saving
                ? 'Salvando...'
                : editingId
                  ? 'Salvar alterações'
                  : 'Cadastrar renda'}
            </button>
          </div>
        </section>
      )}

      <section className="income-list-card">
        <div className="income-list-heading">
          <div>
            <h2>Fontes de renda cadastradas</h2>
            <p>Consulte, edite, ative ou desative suas rendas.</p>
          </div>
          <span className="income-count">{totalRegistered} registros</span>
        </div>

        {sources.length === 0 ? (
          <div className="income-empty">
            <div className="income-empty-icon">
              <Wallet size={28} />
            </div>
            <strong>Nenhuma renda cadastrada</strong>
            <p>Adicione sua primeira fonte de renda para começar.</p>
            <button type="button" onClick={openNewForm}>
              <Plus size={17} /> Adicionar renda
            </button>
          </div>
        ) : (
          <div className="income-table">
            {sources.map((source) => (
              <article
                className={`income-source-row ${!source.is_active ? 'is-inactive' : ''}`}
                key={source.id}
              >
                <div className="income-source-symbol">
                  <Wallet size={20} />
                </div>

                <div className="income-source-main">
                  <strong>{source.name}</strong>
                  <span>
                    {frequencies.find(
                      (item) => item.value === source.frequency
                    )?.label}
                    {source.receive_day
                      ? ` · Recebimento dia ${source.receive_day}`
                      : ''}
                  </span>
                </div>

                <div className="income-source-value">
                  <strong>{currency(Number(source.amount))}</strong>
                  <span>
                    Estimativa mensal: {currency(calculateMonthlyIncome(source))}
                  </span>
                </div>

                <span
                  className={`income-status ${source.is_active ? 'active' : 'inactive'}`}
                >
                  {source.is_active ? 'Ativa' : 'Desativada'}
                </span>

                <div className="income-row-actions">
                  <button
                    type="button"
                    onClick={() => handleToggle(source)}
                    title={source.is_active ? 'Desativar renda' : 'Ativar renda'}
                    aria-label={source.is_active ? 'Desativar renda' : 'Ativar renda'}
                  >
                    <Power size={17} />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleEdit(source)}
                    title="Editar renda"
                    aria-label="Editar renda"
                  >
                    <Pencil size={17} />
                  </button>

                  <button
                    type="button"
                    className="income-delete-action"
                    onClick={() => source.id && handleDelete(source.id)}
                    title="Excluir renda"
                    aria-label="Excluir renda"
                  >
                    <Trash2 size={17} />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <footer className="income-footer">
        <button
          type="button"
          className="income-footer-back"
          onClick={onBack}
        >
          Voltar
        </button>

        <button
          type="button"
          className="income-footer-continue"
          onClick={() => onContinue(monthlyIncome)}
          disabled={activeSources.length === 0}
        >
          Atualizar painel financeiro
        </button>
      </footer>
    </main>
  )
}
