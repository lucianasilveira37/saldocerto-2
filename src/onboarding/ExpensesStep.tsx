
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react'
import { supabase } from '../lib/supabase'
import {
  Plus,
  Pencil,
  Trash2,
  X,
  Wallet,
  CalendarDays,
  Repeat,
  Receipt,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ShieldCheck,
} from 'lucide-react'

interface ExpensesStepProps {
  onContinue: () => void
  onBack: () => void
}

interface Category {
  id: string
  name: string
  icon: string | null
}

type ExpenseType = 'fixed' | 'variable'
type DisplayExpenseType = ExpenseType | 'fixed-occurrence'

interface ExpenseItem {
  id: string
  name: string
  amount: number
  category_id: string | null
  category_name: string
  payment_method: string | null
  notes: string | null
  type: DisplayExpenseType
  recurrence?: string
  due_day?: number | null
  expense_date?: string
  is_paid?: boolean
  fixed_expense_id?: string | null
  period_key?: string
}

const recurrenceOptions = [
  { value: 'weekly', label: 'Semanal' },
  { value: 'biweekly', label: 'Quinzenal' },
  { value: 'monthly', label: 'Mensal' },
  { value: 'yearly', label: 'Anual' },
]

const currency = (value: number) =>
  value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  })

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

function getMonthlyFixedAmount(item: ExpenseItem) {
  switch (item.recurrence) {
    case 'weekly':
      return item.amount * 52 / 12
    case 'biweekly':
      return item.amount * 26 / 12
    case 'yearly':
      return item.amount / 12
    case 'monthly':
    default:
      return item.amount
  }
}

export default function ExpensesStep({
  onContinue,
  onBack,
}: ExpensesStepProps) {
  const [categories, setCategories] = useState<Category[]>([])
  const [expenses, setExpenses] = useState<ExpenseItem[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const [type, setType] = useState<ExpenseType>('variable')
  const [name, setName] = useState('')
  const [amount, setAmount] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [paymentMethod, setPaymentMethod] = useState('')
  const [notes, setNotes] = useState('')
  const [recurrence, setRecurrence] = useState('monthly')
  const [dueDay, setDueDay] = useState('')
  const [expenseDate, setExpenseDate] = useState(getLocalDate())

  const [editing, setEditing] = useState<ExpenseItem | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [selectedMonth, setSelectedMonth] = useState(getCurrentPeriod())
  const [filterType, setFilterType] = useState<'all' | ExpenseType>('all')
  const [monthlySpendingLimit, setMonthlySpendingLimit] = useState(0)
  const [soundEnabled, setSoundEnabled] = useState(true)

const audioContextRef = useRef<AudioContext | null>(null)

const playedAlertsRef = useRef<Set<number>>(new Set())

const previousAlertLevelRef = useRef(0)

function getAudioContext(): AudioContext {
  if (!audioContextRef.current) {
    audioContextRef.current = new AudioContext()
  }

  return audioContextRef.current
}

function playTone(
  frequency: number,
  duration: number,
  volume = 0.15,
  oscillatorType: OscillatorType = 'sine',
  force = false
) {
  if (!soundEnabled && !force) return

  try {
    const context = getAudioContext()

    if (context.state === 'suspended') {
      void context.resume()
    }

    const oscillator = context.createOscillator()
    const gain = context.createGain()

    oscillator.type = oscillatorType
    oscillator.frequency.setValueAtTime(
      frequency,
      context.currentTime
    )

    gain.gain.setValueAtTime(volume, context.currentTime)
    gain.gain.exponentialRampToValueAtTime(
      0.001,
      context.currentTime + duration
    )

    oscillator.connect(gain)
    gain.connect(context.destination)

    oscillator.start(context.currentTime)
    oscillator.stop(context.currentTime + duration)
  } catch (error) {
    console.error('Erro ao reproduzir som:', error)
  }
}

function playAlert(level: number) {
  if (!soundEnabled) return

  switch (level) {
    case 1:
      playTone(880, 0.18)
      break

    case 2:
      playTone(740, 0.18)
      window.setTimeout(() => playTone(740, 0.18), 230)
      break

    case 3:
      playTone(880, 0.22, 0.2)
      window.setTimeout(() => playTone(880, 0.22, 0.2), 260)
      window.setTimeout(() => playTone(1040, 0.35, 0.22), 520)
      break

    case 4:
      playTone(220, 0.45, 0.25, 'triangle')
      window.setTimeout(
        () => playTone(165, 0.55, 0.25, 'triangle'),
        350
      )
      break
  }
}

function testSound() {
  try {
    const context = getAudioContext()

    if (context.state === 'suspended') {
      void context.resume()
    }

    playTone(660, 0.15, 0.18, 'sine', true)

    window.setTimeout(() => {
      playTone(880, 0.2, 0.18, 'sine', true)
    }, 220)
  } catch (error) {
    console.error('Erro ao testar som:', error)
  }
} 
useEffect(() => {
    loadData()
    // A carga inicial é feita quando a tela é aberta.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    async function loadBudgetLimit() {
      const { data: authData } = await supabase.auth.getUser()
      const user = authData.user
      if (!user) {
        setMonthlySpendingLimit(0)
        return
      }

      const { data, error: budgetError } = await supabase
        .from('budgets')
        .select('spending_limit')
        .eq('user_id', user.id)
        .eq('period_key', selectedMonth)
        .maybeSingle()

      if (budgetError) {
        console.error('Erro ao carregar limite do orçamento:', budgetError)
        setMonthlySpendingLimit(0)
        return
      }

      setMonthlySpendingLimit(Number(data?.spending_limit ?? 0))
    }


    loadBudgetLimit()
  }, [selectedMonth])


  async function loadData() {
    setLoading(true)
    setError('')

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser()

      if (authError) throw authError

      const user = authData.user

      if (!user) {
        throw new Error(
          'Sua sessão não foi encontrada. Entre novamente na sua conta.'
        )
      }

      const [categoryResult, expenseResult, fixedResult] =
        await Promise.all([
          supabase
            .from('categories')
            .select('id, name, icon')
            .eq('is_active', true)
            .order('sort_order', { ascending: true }),

          supabase
            .from('expenses')
            .select(`
              id,
              name,
              amount,
              category_id,
              payment_method,
              notes,
              expense_date,
              expense_type,
              is_paid,
              fixed_expense_id,
              period_key
            `)
            .eq('user_id', user.id)
            .order('expense_date', { ascending: false }),

          supabase
            .from('fixed_expenses')
            .select(`
              id,
              name,
              amount,
              category_id,
              payment_method,
              notes,
              recurrence,
              due_day
            `)
            .eq('user_id', user.id)
            .eq('active', true)
            .order('name', { ascending: true }),
        ])

      if (categoryResult.error) throw categoryResult.error
      if (expenseResult.error) throw expenseResult.error
      if (fixedResult.error) throw fixedResult.error

      const loadedCategories = categoryResult.data || []
      setCategories(loadedCategories)

      const categoryName = (id: string | null) =>
        loadedCategories.find((category) => category.id === id)?.name ||
        'Sem categoria'

      const expenseRecords: ExpenseItem[] =
        (expenseResult.data || []).map((item) => ({
          id: item.id,
          name: item.name,
          amount: Number(item.amount),
          category_id: item.category_id,
          category_name: categoryName(item.category_id),
          payment_method: item.payment_method,
          notes: item.notes,
          expense_date: item.expense_date,
          type:
            item.expense_type === 'fixed'
              ? 'fixed-occurrence'
              : 'variable',
          is_paid: item.is_paid ?? false,
          fixed_expense_id: item.fixed_expense_id,
          period_key: item.period_key,
        }))

      const fixedExpenses: ExpenseItem[] =
        (fixedResult.data || []).map((item) => ({
          id: item.id,
          name: item.name,
          amount: Number(item.amount),
          category_id: item.category_id,
          category_name: categoryName(item.category_id),
          payment_method: item.payment_method,
          notes: item.notes,
          type: 'fixed',
          recurrence: item.recurrence,
          due_day: item.due_day,
        }))

      setExpenses([...fixedExpenses, ...expenseRecords])
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível carregar suas despesas.'
      )
    } finally {
      setLoading(false)
    }
  }

  function resetForm() {
    setName('')
    setAmount('')
    setCategoryId('')
    setPaymentMethod('')
    setNotes('')
    setRecurrence('monthly')
    setDueDay('')
    setExpenseDate(getLocalDate())
    setEditing(null)
    setFormOpen(false)
  }

function openNewForm(expenseType: ExpenseType) {
  resetForm()

  playedAlertsRef.current.clear()
  previousAlertLevelRef.current = 0

  setType(expenseType)
  setError('')
  setSuccess('')
  setFormOpen(true)
}

  function handleEdit(item: ExpenseItem) {
    if (item.type === 'fixed-occurrence') {
      setError(
        'As ocorrências geradas de despesas fixas não podem ser editadas por esta tela.'
      )
      return
    }

    setEditing(item)
    setType(item.type)
    setName(item.name)
    setAmount(String(item.amount).replace('.', ','))
    setCategoryId(item.category_id || '')
    setPaymentMethod(item.payment_method || '')
    setNotes(item.notes || '')
    setRecurrence(item.recurrence || 'monthly')
    setDueDay(item.due_day ? String(item.due_day) : '')
    setExpenseDate(item.expense_date || getLocalDate())
    setError('')
    setSuccess('')
    setFormOpen(true)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setSuccess('')

    const parsedAmount = Number(
      amount.replace(/\./g, '').replace(',', '.')
    )

    if (!name.trim()) {
      setError('Informe o nome da despesa.')
      return
    }

    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Informe um valor válido para a despesa.')
      return
    }

    const parsedDueDay = dueDay ? Number(dueDay) : null

    if (
      type === 'fixed' &&
      parsedDueDay !== null &&
      (!Number.isInteger(parsedDueDay) ||
        parsedDueDay < 1 ||
        parsedDueDay > 31)
    ) {
      setError('O dia de vencimento deve estar entre 1 e 31.')
      return
    }

    if (type === 'variable' && !expenseDate) {
      setError('Informe a data da despesa.')
      return
    }

    setSaving(true)

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser()

      if (authError) throw authError

      const user = authData.user

      if (!user) throw new Error('Usuário não autenticado.')

      const commonData = {
        user_id: user.id,
        name: name.trim(),
        amount: parsedAmount,
        category_id: categoryId || null,
        payment_method: paymentMethod || null,
        notes: notes.trim() || null,
      }

      if (type === 'fixed') {
        const fixedData = {
          ...commonData,
          recurrence,
          due_day: parsedDueDay,
          active: true,
        }

        const result = editing
          ? await supabase
              .from('fixed_expenses')
              .update(fixedData)
              .eq('id', editing.id)
              .eq('user_id', user.id)
          : await supabase
              .from('fixed_expenses')
              .insert(fixedData)

        if (result.error) throw result.error
      } else {
        const variableData = {
          ...commonData,
          expense_type: 'variable',
          expense_date: expenseDate,
          is_paid: editing?.type === 'variable'
            ? editing.is_paid ?? false
            : false,
          period_key: expenseDate.slice(0, 7),
        }

        const result = editing
          ? await supabase
              .from('expenses')
              .update(variableData)
              .eq('id', editing.id)
              .eq('user_id', user.id)
          : await supabase
              .from('expenses')
              .insert(variableData)

        if (result.error) throw result.error
      }

      resetForm()
      await loadData()

      setSuccess(
        editing
          ? 'Despesa atualizada com sucesso!'
          : 'Despesa cadastrada com sucesso!'
      )
    } catch (err) {
      console.error('Erro ao salvar despesa:', err)
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível salvar a despesa.'
      )
    } finally {
      setSaving(false)
    }
  }

  async function togglePayment(item: ExpenseItem) {
    if (item.type === 'fixed') return

    setError('')
    setSuccess('')

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser()

      if (authError) throw authError

      const user = authData.user

      if (!user) throw new Error('Usuário não autenticado.')

      const nextPaidStatus = !item.is_paid

      const { error: updateError } = await supabase
        .from('expenses')
        .update({ is_paid: nextPaidStatus })
        .eq('id', item.id)
        .eq('user_id', user.id)

      if (updateError) throw updateError

      await loadData()

      setSuccess(
        nextPaidStatus
          ? 'Despesa marcada como paga!'
          : 'Pagamento desfeito. Despesa voltou para pendente.'
      )
    } catch (err) {
      console.error('Erro ao atualizar pagamento:', err)
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível atualizar o pagamento.'
      )
    }
  }

  async function handleDelete(item: ExpenseItem) {
    const confirmed = window.confirm(
      item.type === 'fixed-occurrence'
        ? `Deseja realmente excluir esta ocorrência de "${item.name}"?`
        : `Deseja realmente excluir a despesa "${item.name}"?`
    )

    if (!confirmed) return

    setError('')
    setSuccess('')

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser()

      if (authError) throw authError

      const user = authData.user

      if (!user) throw new Error('Usuário não autenticado.')

      const table =
        item.type === 'fixed' ? 'fixed_expenses' : 'expenses'

      const { error: deleteError } = await supabase
        .from(table)
        .delete()
        .eq('id', item.id)
        .eq('user_id', user.id)

      if (deleteError) throw deleteError

      if (editing?.id === item.id) resetForm()

      await loadData()
      setSuccess('Despesa excluída com sucesso!')
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível excluir a despesa.'
      )
    }
  }

  const fixedExpenses = expenses.filter(
    (item) => item.type === 'fixed'
  )

  const variableExpenses = expenses.filter(
    (item) =>
      item.type === 'variable' &&
      (item.expense_date || '').slice(0, 7) === selectedMonth
  )

  const fixedOccurrences = expenses.filter(
    (item) =>
      item.type === 'fixed-occurrence' &&
      (item.expense_date || '').slice(0, 7) === selectedMonth
  )

  const totalFixed = fixedExpenses.reduce(
    (total, item) => total + getMonthlyFixedAmount(item),
    0
  )

  const totalVariable = variableExpenses.reduce(
    (total, item) => total + item.amount,
    0
  )

  const totalExpenses = totalFixed + totalVariable

  const periodExpenses = [...fixedOccurrences, ...variableExpenses]

  const totalPaid = periodExpenses
    .filter((item) => item.is_paid)
    .reduce((total, item) => total + item.amount, 0)

  const totalPending = periodExpenses
    .filter((item) => !item.is_paid)
    .reduce((total, item) => total + item.amount, 0)

  const visibleExpenses = expenses.filter((item) => {
    if (
      filterType === 'variable' &&
      item.type !== 'variable'
    ) {
      return false
    }

    if (
      filterType === 'fixed' &&
      item.type !== 'fixed' &&
      item.type !== 'fixed-occurrence'
    ) {
      return false
    }

    if (
      item.type === 'variable' ||
      item.type === 'fixed-occurrence'
    ) {
      return (item.expense_date || '').slice(0, 7) === selectedMonth
    }

    return true
  })

  function changeMonth(direction: number) {
    const [year, month] = selectedMonth.split('-').map(Number)
    const date = new Date(year, month - 1 + direction, 1)

    const nextMonth = `${date.getFullYear()}-${String(
      date.getMonth() + 1
    ).padStart(2, '0')}`

    setSelectedMonth(nextMonth)
  }

  const selectedMonthLabel = new Date(
    Number(selectedMonth.slice(0, 4)),
    Number(selectedMonth.slice(5, 7)) - 1,
    1
  ).toLocaleDateString('pt-BR', {
    month: 'long',
    year: 'numeric',
  })
  const paidInSelectedMonth = expenses
    .filter(
      (item) =>
        item.type === 'fixed-occurrence' &&
        (item.expense_date || '').slice(0, 7) === selectedMonth &&
        item.is_paid
    )
    .concat(
      expenses.filter(
        (item) =>
          item.type === 'variable' &&
          (item.expense_date || '').slice(0, 7) === selectedMonth &&
          item.is_paid
      )
    )
    .reduce((total, item) => total + item.amount, 0)


  const parsedPreviewAmount = Number(
    amount.replace(/\./g, '').replace(',', '.')
  )
  const previewAmount = Number.isFinite(parsedPreviewAmount)
    ? Math.max(0, parsedPreviewAmount)
    : 0
  const editingPaidAmount =
    editing?.type === 'variable' &&
    editing.is_paid &&
    (editing.expense_date || '').slice(0, 7) === selectedMonth
      ? editing.amount
      : 0
  const paidBeforePreview = Math.max(0, paidInSelectedMonth - editingPaidAmount)
  const projectedPaid = paidBeforePreview + previewAmount
  const projectedPercentage = monthlySpendingLimit > 0
    ? (projectedPaid / monthlySpendingLimit) * 100
    : 0
  const progressWidth = Math.min(100, Math.max(0, projectedPercentage))
  const remainingAfterPreview = monthlySpendingLimit - projectedPaid
  const health = projectedPercentage >= 100
    ? { label: 'LIMITE EXCEDIDO', color: '#ef4444', background: '#fef2f2', text: 'Esta despesa ultrapassa seu limite de gastos. Avalie se é possível adiar ou reduzir o valor.', icon: AlertTriangle }
    : projectedPercentage >= 90
      ? { label: 'RISCO ELEVADO', color: '#f97316', background: '#fff7ed', text: 'Seu orçamento ficará quase totalmente comprometido. Evite novos gastos neste mês.', icon: AlertTriangle }
      : projectedPercentage >= 80
        ? { label: 'ATENÇÃO', color: '#eab308', background: '#fefce8', text: 'Você está se aproximando do limite. Considere priorizar despesas essenciais.', icon: AlertTriangle }
        : { label: 'SAUDÁVEL', color: '#22c55e', background: '#f0fdf4', text: 'Seu orçamento está dentro da faixa de controle. Continue acompanhando seus gastos.', icon: ShieldCheck }
const currentAlertLevel =
  projectedPercentage > 100
    ? 4
    : projectedPercentage >= 100
      ? 3
      : projectedPercentage >= 90
        ? 2
        : projectedPercentage >= 80
          ? 1
          : 0

          useEffect(() => {
  if (
    !formOpen ||
    type !== 'variable' ||
    !amount.trim() ||
    previewAmount <= 0 ||
    monthlySpendingLimit <= 0
  ) {
    previousAlertLevelRef.current = 0
    return
  }

  const previousLevel = previousAlertLevelRef.current

  if (
    soundEnabled &&
    currentAlertLevel > previousLevel &&
    currentAlertLevel > 0 &&
    !playedAlertsRef.current.has(currentAlertLevel)
  ) {
    playedAlertsRef.current.add(currentAlertLevel)
    playAlert(currentAlertLevel)
  }

  previousAlertLevelRef.current = currentAlertLevel
}, [
  currentAlertLevel,
  formOpen,
  type,
  amount,
  previewAmount,
  monthlySpendingLimit,
  soundEnabled,
])
  return (
    <main className="expenses-page">
      <header className="expenses-heading">
        <div>
          <span className="expenses-eyebrow">CONTROLE FINANCEIRO</span>
          <h1>Minhas despesas</h1>
          <p>Organize seus gastos fixos e variáveis em um só lugar.</p>
        </div>

        <div className="expenses-heading-actions">
          <button
            type="button"
            className="expenses-add-variable"
            onClick={() => openNewForm('variable')}
          >
            <Plus size={17} /> Despesa variável
          </button>

          <button
            type="button"
            className="expenses-add-fixed"
            onClick={() => openNewForm('fixed')}
          >
            <Plus size={17} /> Despesa fixa
          </button>
        </div>
      </header>

      <section className="expenses-month-selector">
        <button
          type="button"
          onClick={() => changeMonth(-1)}
          aria-label="Mês anterior"
        >
          ‹
        </button>

        <div>
          <CalendarDays size={17} />
          <strong>{selectedMonthLabel}</strong>
        </div>

        <button
          type="button"
          onClick={() => changeMonth(1)}
          aria-label="Próximo mês"
        >
          ›
        </button>
      </section>

      <section className="expenses-summary-grid">
        <article className="expenses-summary-card fixed">
          <div className="expenses-summary-icon">
            <Repeat size={21} />
          </div>
          <span>Despesas fixas mensais</span>
          <strong>{currency(totalFixed)}</strong>
          <small>Valores convertidos para estimativa mensal</small>
        </article>

        <article className="expenses-summary-card variable">
          <div className="expenses-summary-icon">
            <Receipt size={21} />
          </div>
          <span>Despesas variáveis</span>
          <strong>{currency(totalVariable)}</strong>
          <small>Lançamentos de {selectedMonthLabel}</small>
        </article>

        <article className="expenses-summary-card total">
          <div className="expenses-summary-icon">
            <Wallet size={21} />
          </div>
          <span>Total de despesas estimado</span>
          <strong>{currency(totalExpenses)}</strong>
          <small>Fixas mensais + variáveis do período</small>
        </article>
      </section>

      <section className="expenses-summary-grid">
        <article className="expenses-summary-card total">
          <div className="expenses-summary-icon">
            <CheckCircle2 size={21} />
          </div>
          <span>Total pago no período</span>
          <strong>{currency(totalPaid)}</strong>
          <small>Ocorrências fixas e despesas variáveis pagas</small>
        </article>

        <article className="expenses-summary-card variable">
          <div className="expenses-summary-icon">
            <Clock size={21} />
          </div>
          <span>Total pendente no período</span>
          <strong>{currency(totalPending)}</strong>
          <small>Despesas ainda não pagas</small>
        </article>
      </section>

      {error && (
        <div className="expenses-feedback error" role="alert">
          {error}
        </div>
      )}

      {success && (
        <div className="expenses-feedback success" role="status">
          {success}
        </div>
      )}

      {formOpen && (
        <section className="expenses-form-card">
          <div className="expenses-form-heading">
            <div>
              <span className="expenses-eyebrow">
                {editing ? 'ATUALIZAÇÃO' : 'NOVO CADASTRO'}
              </span>

              <h2>
                {editing
                  ? 'Editar despesa'
                  : type === 'fixed'
                    ? 'Cadastrar despesa fixa'
                    : 'Cadastrar despesa variável'}
              </h2>
            </div>

            <button
              type="button"
              className="expenses-close-button"
              onClick={resetForm}
              aria-label="Fechar formulário"
            >
              <X size={20} />
            </button>
          </div>

          {!editing && (
            <div className="expenses-type-selector">
              <button
                type="button"
                className={type === 'variable' ? 'selected' : ''}
                onClick={() => setType('variable')}
              >
                Despesa variável
              </button>

              <button
                type="button"
                className={type === 'fixed' ? 'selected' : ''}
                onClick={() => setType('fixed')}
              >
                Despesa fixa
              </button>
            </div>
          )}

          <form onSubmit={handleSave}>
            <div className="expenses-form-grid">
              <div className="expenses-field full">
                <label htmlFor="expense-name">Nome da despesa</label>
                <input
                  id="expense-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Ex.: Aluguel, mercado, energia..."
                  required
                />
              </div>

              <div className="expenses-field">
                <label htmlFor="expense-amount">Valor (R$)</label>
                <input
                  id="expense-amount"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  placeholder="Ex.: 150,00"
                  inputMode="decimal"
                  required
                />
              </div>

              {type === 'variable' && amount.trim() !== '' && previewAmount > 0 && (
                <div
                  className="expenses-health-panel"
                  style={{
                    gridColumn: '1 / -1',
                    border: `1px solid ${health.color}55`,
                    background: health.background,
                    borderRadius: 16,
                    padding: 16,
                    color: '#1f2937',
                    display: 'grid',
                    gap: 12,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                    <strong style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <health.icon size={20} color={health.color} /> Saúde do orçamento
                    </strong>
                    <span style={{ background: health.color, color: '#fff', borderRadius: 999, padding: '5px 10px', fontSize: 11, fontWeight: 800 }}>
                      {health.label}
                    </span>
                  </div>
                  <div
  style={{
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    flexWrap: 'wrap',
  }}
>
  <label
    style={{
      display: 'flex',
      alignItems: 'center',
      gap: 8,
      fontSize: 13,
      cursor: 'pointer',
    }}
  >
    <input
      type="checkbox"
      checked={soundEnabled}
      onChange={(event) => setSoundEnabled(event.target.checked)}
    />
    Alertas sonoros
  </label>

  <button
    type="button"
    onClick={testSound}
    style={{
      border: '1px solid #d1d5db',
      borderRadius: 10,
      padding: '8px 12px',
      background: '#fff',
      cursor: 'pointer',
      fontSize: 12,
      fontWeight: 600,
    }}
  >
    🔊 Testar som
  </button>
</div>

                  {monthlySpendingLimit > 0 ? (
                    <>
                      <div>
                        <strong style={{ fontSize: 28, color: health.color }}>{projectedPercentage.toFixed(1).replace('.', ',')}%</strong>
                        <div style={{ fontSize: 13, opacity: 0.8 }}>do limite utilizado se esta despesa for paga</div>
                      </div>
                      <div style={{ height: 14, background: '#e5e7eb', borderRadius: 999, overflow: 'hidden' }}>
                        <div style={{ height: '100%', width: `${progressWidth}%`, background: health.color, borderRadius: 999, transition: 'width 300ms ease, background 300ms ease' }} />
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', fontSize: 12 }}>
                        <span>Pago atual: {currency(paidBeforePreview)}</span>
                        <span>Limite: {currency(monthlySpendingLimit)}</span>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10 }}>
                        <div style={{ background: '#ffffffb8', borderRadius: 10, padding: 10 }}>
                          <small style={{ display: 'block', opacity: 0.7 }}>Nova despesa</small>
                          <strong>{currency(previewAmount)}</strong>
                        </div>
                        <div style={{ background: '#ffffffb8', borderRadius: 10, padding: 10 }}>
                          <small style={{ display: 'block', opacity: 0.7 }}>Saldo após pagar</small>
                          <strong style={{ color: remainingAfterPreview < 0 ? health.color : '#16a34a' }}>{currency(remainingAfterPreview)}</strong>
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 13, lineHeight: 1.5 }}>
                        <health.icon size={18} color={health.color} style={{ flexShrink: 0, marginTop: 2 }} />
                        <span>{health.text}</span>
                      </div>
                    </>
                  ) : (
                    <div style={{ fontSize: 13, lineHeight: 1.5 }}>
                      Ainda não há limite de gastos configurado para este mês. Configure seu orçamento para visualizar a projeção de saúde financeira.
                    </div>
                  )}
                </div>
              )}

              <div className="expenses-field">
                <label htmlFor="expense-category">Categoria</label>
                <select
                  id="expense-category"
                  value={categoryId}
                  onChange={(event) => setCategoryId(event.target.value)}
                >
                  <option value="">Selecione uma categoria</option>

                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </div>

              {type === 'fixed' ? (
                <>
                  <div className="expenses-field">
                    <label htmlFor="expense-recurrence">Frequência</label>
                    <select
                      id="expense-recurrence"
                      value={recurrence}
                      onChange={(event) => setRecurrence(event.target.value)}
                    >
                      {recurrenceOptions.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="expenses-field">
                    <label htmlFor="expense-due-day">
                      Dia do vencimento
                    </label>
                    <input
                      id="expense-due-day"
                      type="number"
                      min="1"
                      max="31"
                      value={dueDay}
                      onChange={(event) => setDueDay(event.target.value)}
                      placeholder="Ex.: 10"
                    />
                  </div>
                </>
              ) : (
                <div className="expenses-field">
                  <label htmlFor="expense-date">Data da despesa</label>
                  <input
                    id="expense-date"
                    type="date"
                    value={expenseDate}
                    onChange={(event) => setExpenseDate(event.target.value)}
                    required
                  />
                </div>
              )}

              <div className="expenses-field">
                <label htmlFor="expense-payment">Forma de pagamento</label>
                <select
                  id="expense-payment"
                  value={paymentMethod}
                  onChange={(event) => setPaymentMethod(event.target.value)}
                >
                  <option value="">Não informado</option>
                  <option value="Dinheiro">Dinheiro</option>
                  <option value="Pix">Pix</option>
                  <option value="Débito">Cartão de débito</option>
                  <option value="Crédito">Cartão de crédito</option>
                  <option value="Boleto">Boleto</option>
                  <option value="Transferência">Transferência</option>
                  <option value="Outro">Outro</option>
                </select>
              </div>

              <div className="expenses-field full">
                <label htmlFor="expense-notes">Observações</label>
                <textarea
                  id="expense-notes"
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="Informações adicionais (opcional)"
                  rows={3}
                />
              </div>
            </div>

            <div className="expenses-form-actions">
              <button
                type="button"
                className="expenses-cancel-button"
                onClick={resetForm}
              >
                Cancelar
              </button>

              <button
                type="submit"
                className="expenses-save-button"
                disabled={saving}
              >
                {saving
                  ? 'Salvando...'
                  : editing
                    ? 'Salvar alterações'
                    : 'Cadastrar despesa'}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="expenses-list-card">
        <div className="expenses-list-heading">
          <div>
            <h2>Despesas cadastradas</h2>
            <p>
              Acompanhe os modelos fixos, as ocorrências mensais e as
              despesas variáveis.
            </p>
          </div>

          <span className="expenses-count">
            {visibleExpenses.length} registros
          </span>
        </div>

        <div className="expenses-filters">
          <button
            type="button"
            className={filterType === 'all' ? 'active' : ''}
            onClick={() => setFilterType('all')}
          >
            Todas
          </button>

          <button
            type="button"
            className={filterType === 'fixed' ? 'active' : ''}
            onClick={() => setFilterType('fixed')}
          >
            Fixas
          </button>

          <button
            type="button"
            className={filterType === 'variable' ? 'active' : ''}
            onClick={() => setFilterType('variable')}
          >
            Variáveis
          </button>
        </div>

        {loading ? (
          <div className="expenses-loading">
            <div className="expenses-spinner" />
            <p>Carregando suas despesas...</p>
          </div>
        ) : visibleExpenses.length === 0 ? (
          <div className="expenses-empty">
            <div className="expenses-empty-icon">
              <Receipt size={28} />
            </div>

            <strong>Nenhuma despesa encontrada</strong>
            <p>Não há despesas para o filtro e mês selecionados.</p>

            <div className="expenses-empty-actions">
              <button
                type="button"
                onClick={() => openNewForm('variable')}
              >
                <Plus size={16} /> Despesa variável
              </button>

              <button
                type="button"
                onClick={() => openNewForm('fixed')}
              >
                <Plus size={16} /> Despesa fixa
              </button>
            </div>
          </div>
        ) : (
          <div className="expenses-list">
            {visibleExpenses.map((item) => (
              <article
                className="expenses-row"
                key={`${item.type}-${item.id}`}
              >
                <div className={`expenses-row-icon ${
                  item.type === 'fixed-occurrence' ? 'fixed' : item.type
                }`}>
                  {item.type === 'fixed' ||
                  item.type === 'fixed-occurrence' ? (
                    <Repeat size={20} />
                  ) : (
                    <Receipt size={20} />
                  )}
                </div>

                <div className="expenses-row-main">
                  <strong>{item.name}</strong>
                  <span>{item.category_name}</span>

                  <small>
                    {item.type === 'fixed'
                      ? `Modelo fixo · ${
                          recurrenceOptions.find(
                            (option) => option.value === item.recurrence
                          )?.label || 'Mensal'
                        }${
                          item.due_day
                            ? ` · Vence dia ${item.due_day}`
                            : ''
                        }`
                      : item.type === 'fixed-occurrence'
                        ? `Ocorrência fixa · ${item.expense_date || ''}`
                        : `Variável · ${item.expense_date || ''}`}
                  </small>

                  {item.type !== 'fixed' && (
                    <span
                      className={
                        item.is_paid
                          ? 'expense-paid'
                          : 'expense-pending'
                      }
                    >
                      {item.is_paid ? (
                        <>
                          <CheckCircle2 size={14} />
                          Paga
                        </>
                      ) : (
                        <>
                          <Clock size={14} />
                          Pendente
                        </>
                      )}
                    </span>
                  )}
                </div>

                <div className="expenses-row-value">
                  <strong>{currency(item.amount)}</strong>

                  {item.type === 'fixed' && (
                    <span>
                      Estimativa mensal:{' '}
                      {currency(getMonthlyFixedAmount(item))}
                    </span>
                  )}

                  {item.payment_method && (
                    <small>{item.payment_method}</small>
                  )}
                </div>

                <span
                  className={`expenses-type-badge ${
                    item.type === 'fixed-occurrence'
                      ? 'fixed'
                      : item.type
                  }`}
                >
                  {item.type === 'fixed'
                    ? 'Modelo fixo'
                    : item.type === 'fixed-occurrence'
                      ? 'Ocorrência'
                      : 'Variável'}
                </span>

                <div className="expenses-row-actions">
                  {item.type !== 'fixed' && (
                    <button
                      type="button"
                      onClick={() => togglePayment(item)}
                      title={
                        item.is_paid
                          ? 'Desfazer pagamento'
                          : 'Marcar como paga'
                      }
                      aria-label={
                        item.is_paid
                          ? `Desfazer pagamento de ${item.name}`
                          : `Marcar ${item.name} como paga`
                      }
                    >
                      {item.is_paid ? 'Desfazer' : 'Marcar paga'}
                    </button>
                  )}

                  {item.type !== 'fixed-occurrence' && (
                    <button
                      type="button"
                      onClick={() => handleEdit(item)}
                      aria-label={`Editar ${item.name}`}
                      title="Editar"
                    >
                      <Pencil size={17} />
                    </button>
                  )}

                  <button
                    type="button"
                    className="delete"
                    onClick={() => handleDelete(item)}
                    aria-label={`Excluir ${item.name}`}
                    title="Excluir"
                  >
                    <Trash2 size={17} />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <footer className="expenses-footer">
        <button
          type="button"
          className="expenses-back-button"
          onClick={onBack}
        >
          Voltar
        </button>

        <button
          type="button"
          className="expenses-continue-button"
          onClick={onContinue}
          disabled={loading}
        >
          Atualizar painel financeiro
        </button>
      </footer>
    </main>
  )
}
