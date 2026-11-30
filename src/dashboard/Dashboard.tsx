
import { useEffect, useState } from 'react'
import {
  Wallet,
  TrendingUp,
  TrendingDown,
  ShieldCheck,
  PiggyBank,
  Receipt,
  Repeat,
  CalendarDays,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  ArrowUpRight,
  Plus,
  Settings,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import IncomeStep from '../onboarding/IncomeStep'
import ExpensesStep from '../onboarding/ExpensesStep'
import BudgetStep from '../onboarding/BudgetStep'
import AdminSubscriptions from './AdminSubscriptions'

interface DashboardProps {
  nome: string
  onLogout: () => void
  isAdmin?: boolean
}

type Section =
  | 'overview'
  | 'income'
  | 'expenses'
  | 'budget'
  | 'subscriptions'

interface Budget {
  spending_percentage: number
  spending_limit: number
  protected_reserve: number
}

const currency = (value: number) =>
  value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  })

function getCurrentPeriod() {
  const now = new Date()

  return `${now.getFullYear()}-${String(
    now.getMonth() + 1,
  ).padStart(2, '0')}`
}

function changePeriod(periodKey: string, amount: number) {
  const [year, month] = periodKey.split('-').map(Number)
  const date = new Date(year, month - 1 + amount, 1)

  return `${date.getFullYear()}-${String(
    date.getMonth() + 1,
  ).padStart(2, '0')}`
}

function getMonthInformation(periodKey: string) {
  const [year, month] = periodKey.split('-').map(Number)

  const now = new Date()
  const daysInMonth = new Date(year, month, 0).getDate()

  const isCurrentMonth =
    year === now.getFullYear() &&
    month === now.getMonth() + 1

  const isFutureMonth =
    new Date(year, month - 1, 1) >
    new Date(now.getFullYear(), now.getMonth(), 1)

  return {
    daysInMonth,
    currentDay: isCurrentMonth ? now.getDate() : 1,
    monthName: new Date(year, month - 1, 1).toLocaleDateString(
      'pt-BR',
      {
        month: 'long',
        year: 'numeric',
      },
    ),
    isCurrentMonth,
    isFutureMonth,
  }
}

export default function Dashboard({ nome, onLogout, isAdmin = false }: DashboardProps) {
  const [section, setSection] = useState<Section>('overview')
  const [periodKey, setPeriodKey] = useState(getCurrentPeriod())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [monthlyIncome, setMonthlyIncome] = useState(0)
  const [fixedExpenses, setFixedExpenses] = useState(0)
  const [variableExpenses, setVariableExpenses] = useState(0)
  const [paidExpenses, setPaidExpenses] = useState(0)
  const [pendingExpenses, setPendingExpenses] = useState(0)
  const [budget, setBudget] = useState<Budget | null>(null)

  const currentPeriod = getCurrentPeriod()
  const shouldGenerate = periodKey >= currentPeriod

  const {
    daysInMonth,
    currentDay,
    monthName,
    isCurrentMonth,
    isFutureMonth,
  } = getMonthInformation(periodKey)

  useEffect(() => {
  if (isAdmin) return

  loadDashboard()
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [periodKey, isAdmin])

  async function loadDashboard() {
    setLoading(true)
    setError('')

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser()

      if (authError) throw authError

      const user = authData.user

      if (!user) {
        throw new Error(
          'Não foi possível identificar sua conta. Entre novamente.',
        )
      }

      // Gera despesas fixas e rendas previstas
      // somente para o mês atual ou meses futuros.
      if (shouldGenerate) {
        const [
          fixedGenerationResult,
          incomeGenerationResult,
        ] = await Promise.all([
          supabase.rpc('generate_fixed_expenses_for_period', {
            p_period_key: periodKey,
          }),

          supabase.rpc('generate_income_occurrences_for_period', {
            p_period_key: periodKey,
          }),
        ])

        if (fixedGenerationResult.error) {
          throw fixedGenerationResult.error
        }

        if (incomeGenerationResult.error) {
          throw incomeGenerationResult.error
        }
      }

      // Busca recebimentos, despesas e orçamento do período.
      const [
        incomeOccurrencesResult,
        fixedResult,
        variableResult,
        budgetResult,
      ] = await Promise.all([
        supabase
          .from('income_occurrences')
          .select('amount, is_received')
          .eq('user_id', user.id)
          .eq('period_key', periodKey),

        supabase
          .from('expenses')
          .select('amount, is_paid')
          .eq('user_id', user.id)
          .eq('expense_type', 'fixed')
          .eq('period_key', periodKey),

        supabase
          .from('expenses')
          .select('amount, is_paid')
          .eq('user_id', user.id)
          .eq('expense_type', 'variable')
          .eq('period_key', periodKey),

        supabase
          .from('budgets')
          .select(
            'spending_percentage, spending_limit, protected_reserve',
          )
          .eq('user_id', user.id)
          .eq('period_key', periodKey)
          .maybeSingle(),
      ])

      const queryError =
        incomeOccurrencesResult.error ||
        fixedResult.error ||
        variableResult.error ||
        budgetResult.error

      if (queryError) throw queryError

      // Somente recebimentos confirmados entram na renda disponível.
      const incomeTotal = (incomeOccurrencesResult.data || [])
        .filter((item) => item.is_received)
        .reduce(
          (total, item) => total + Number(item.amount),
          0,
        )

      const fixedRecords = fixedResult.data || []
      const variableRecords = variableResult.data || []

      // Junta todas as despesas do período.
      const allExpenseRecords = [
        ...fixedRecords,
        ...variableRecords,
      ]

      // Total previsto: despesas pagas e pendentes.
      const fixedTotal = fixedRecords.reduce(
        (total, item) => total + Number(item.amount),
        0,
      )

      const variableTotal = variableRecords.reduce(
        (total, item) => total + Number(item.amount),
        0,
      )

      // Total efetivamente pago.
      const paidTotal = allExpenseRecords
        .filter((item) => item.is_paid === true)
        .reduce(
          (total, item) => total + Number(item.amount),
          0,
        )

      // Total ainda pendente.
      const pendingTotal = allExpenseRecords
        .filter((item) => item.is_paid !== true)
        .reduce(
          (total, item) => total + Number(item.amount),
          0,
        )

      setMonthlyIncome(incomeTotal)
      setFixedExpenses(fixedTotal)
      setVariableExpenses(variableTotal)
      setPaidExpenses(paidTotal)
      setPendingExpenses(pendingTotal)

      // Calcula o limite e o valor protegido
      // utilizando a renda efetivamente recebida.
      if (budgetResult.data) {
        const percentage = Number(
          budgetResult.data.spending_percentage,
        )

        const calculatedLimit =
          incomeTotal * percentage / 100

        const calculatedReserve =
          incomeTotal - calculatedLimit

        setBudget({
          spending_percentage: percentage,
          spending_limit: calculatedLimit,
          protected_reserve: calculatedReserve,
        })
      } else {
        setBudget(null)
      }
    } catch (err) {
      console.error('Erro ao carregar painel:', err)

      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível carregar os dados financeiros.',
      )
    } finally {
      setLoading(false)
    }
  }

  function openSection(nextSection: Section) {
    setError('')
    setSection(nextSection)
  }

  async function returnToOverview() {
    setSection('overview')
    await loadDashboard()
  }

  const totalExpenses = fixedExpenses + variableExpenses
  const spendingLimit = budget?.spending_limit ?? 0
  const protectedReserve = budget?.protected_reserve ?? 0
  // Somente despesas efetivamente pagas comprometem o limite.
const availableLimit = spendingLimit - paidExpenses

const usedPercentage =
  spendingLimit > 0
    ? (paidExpenses / spendingLimit) * 100
    : 0
  const progressPercentage = Math.min(
    Math.max(usedPercentage, 0),
    100,
  )

  const fixedPercentage =
    totalExpenses > 0
      ? (fixedExpenses / totalExpenses) * 100
      : 0

  const variablePercentage =
    totalExpenses > 0
      ? (variableExpenses / totalExpenses) * 100
      : 0

  const dailyLimit =
    spendingLimit > 0
      ? spendingLimit / daysInMonth
      : 0

  const remainingDays = isCurrentMonth
    ? Math.max(daysInMonth - currentDay + 1, 1)
    : daysInMonth

  const recommendedDailyAmount =
    availableLimit > 0
      ? availableLimit / remainingDays
      : 0

  const alertLevel =
    usedPercentage >= 100
      ? 'danger'
      : usedPercentage >= 90
        ? 'warning'
        : usedPercentage >= 80
          ? 'attention'
          : 'safe'

  const alertMessage =
    alertLevel === 'danger'
      ? 'Atenção: você atingiu ou ultrapassou seu limite mensal.'
      : alertLevel === 'warning'
        ? 'Cuidado! Você já utilizou pelo menos 90% do limite mensal.'
        : alertLevel === 'attention'
          ? 'Atenção: você já utilizou 80% do limite mensal.'
          : 'Você está dentro do limite planejado. Continue acompanhando seus gastos.'

  if (isAdmin) {
  return (
    <main className="dashboard-container dashboard-modern">
      <header className="dashboard-header">
        <div>
          <div className="dashboard-brand">
            <span className="dashboard-logo">S</span>
            <strong>SaldoCerto 2.0</strong>
          </div>
          <p>Painel administrativo</p>
        </div>

        <button
          type="button"
          className="dashboard-logout"
          onClick={onLogout}
        >
          Sair da conta
        </button>
      </header>

      <section className="dashboard-welcome dashboard-modern-welcome">
        <div>
          <span className="dashboard-eyebrow">
            ADMINISTRAÇÃO
          </span>
          <h1>Olá, administradora!</h1>
          <p>
            Gerencie clientes, pagamentos e assinaturas do SaldoCerto.
          </p>
        </div>
      </section>

      <AdminSubscriptions />
    </main>
  )
}
          if (loading && section === 'overview') {
    return (
      <main className="dashboard-container">
        <section className="dashboard-loading-card">
          <div className="dashboard-loading-spinner" />
          <h2>Preparando seu painel financeiro</h2>
          <p>Estamos atualizando suas informações.</p>
        </section>
      </main>
    )
  }

  return (
    <main className="dashboard-container dashboard-modern">
      <header className="dashboard-header">
        <div>
          <div className="dashboard-brand">
            <span className="dashboard-logo">S</span>
            <strong>SaldoCerto 2.0</strong>
          </div>
          <p>Seu dinheiro. Suas decisões.</p>
        </div>

        <button
          type="button"
          className="dashboard-logout"
          onClick={onLogout}
        >
          Sair da conta
        </button>
      </header>

      <section className="dashboard-welcome dashboard-modern-welcome">
        <div>
          <span className="dashboard-eyebrow">PAINEL FINANCEIRO</span>
          <h1>Olá, {nome || 'usuário'}!</h1>
          <p>
            Acompanhe sua saúde financeira e planeje seus próximos passos.
          </p>
        </div>

        <div className="dashboard-date-badge">
          <button
            type="button"
            aria-label="Mês anterior"
            onClick={() =>
              setPeriodKey((current) => changePeriod(current, -1))
            }
          >
            <ChevronLeft size={18} />
          </button>

          <CalendarDays size={17} />
          <span>{monthName}</span>

          <button
            type="button"
            aria-label="Próximo mês"
            onClick={() =>
              setPeriodKey((current) => changePeriod(current, 1))
            }
          >
            <ChevronRight size={18} />
          </button>
        </div>
      </section>

      <nav className="dashboard-navigation">
        <button
          className={section === 'overview' ? 'active' : ''}
          onClick={() => openSection('overview')}
          type="button"
        >
          Visão geral
        </button>

        <button
          className={section === 'income' ? 'active' : ''}
          onClick={() => openSection('income')}
          type="button"
        >
          Minhas rendas
        </button>

        <button
          className={section === 'expenses' ? 'active' : ''}
          onClick={() => openSection('expenses')}
          type="button"
        >
          Minhas despesas
        </button>

        <button
          className={section === 'budget' ? 'active' : ''}
          onClick={() => openSection('budget')}
          type="button"
        >
          Meu orçamento
        </button>

        {isAdmin && (
  <button
    className={section === 'subscriptions' ? 'active' : ''}
    onClick={() => openSection('subscriptions')}
    type="button"
  >
    Assinaturas
  </button>
)}
      </nav>

      {error && (
        <div className="dashboard-error" role="alert">
          {error}
          <button type="button" onClick={loadDashboard}>
            Tentar novamente
          </button>
        </div>
      )}

      {section === 'overview' && (
        <>
          {isFutureMonth && (
            <div className="dashboard-budget-alert attention">
              <CalendarDays size={18} />
              <span>
                Você está visualizando uma previsão financeira para este mês.
                Somente rendas já confirmadas como recebidas entram no limite
                disponível para gastar.
              </span>
            </div>
          )}

          <section className="dashboard-modern-metrics">
            <article className="dashboard-modern-metric income">
              <div className="dashboard-metric-top">
                <span>Renda recebida</span>
                <span className="dashboard-metric-icon">
                  <TrendingUp size={19} />
                </span>
              </div>
              <strong>{currency(monthlyIncome)}</strong>
              <small>
                Somente recebimentos confirmados no período
              </small>
            </article>

            <article className="dashboard-modern-metric expense">
              <div className="dashboard-metric-top">
                <span>Despesas do mês</span>
                <span className="dashboard-metric-icon">
                  <TrendingDown size={19} />
                </span>
              </div>
              <strong>{currency(totalExpenses)}</strong>
              <small>Fixas e variáveis</small>
            </article>

            <article className="dashboard-modern-metric income">
              <div className="dashboard-metric-top">
                <span>Despesas pagas</span>
                <span className="dashboard-metric-icon">
                  <CheckCircle2 size={19} />
                </span>
              </div>
              <strong>{currency(paidExpenses)}</strong>
              <small>Pagamentos confirmados no período</small>
            </article>

            <article className="dashboard-modern-metric expense">
              <div className="dashboard-metric-top">
                <span>Despesas pendentes</span>
                <span className="dashboard-metric-icon">
                  <AlertTriangle size={19} />
                </span>
              </div>
              <strong>{currency(pendingExpenses)}</strong>
              <small>Despesas ainda não pagas</small>
            </article>

            <article className="dashboard-modern-metric limit">
              <div className="dashboard-metric-top">
                <span>Limite para gastar</span>
                <span className="dashboard-metric-icon">
                  <Wallet size={19} />
                </span>
              </div>
              <strong>
                {budget ? currency(spendingLimit) : 'Não definido'}
              </strong>
              <small>
                {budget
                  ? `${budget.spending_percentage}% da renda recebida`
                  : 'Configure seu orçamento'}
              </small>
            </article>

            <article className="dashboard-modern-metric reserve">
              <div className="dashboard-metric-top">
                <span>Valor protegido</span>
                <span className="dashboard-metric-icon">
                  <ShieldCheck size={19} />
                </span>
              </div>
              <strong>
                {budget ? currency(protectedReserve) : 'Não definido'}
              </strong>
              <small>Parte da renda recebida reservada</small>
            </article>
          </section>

          <section className="dashboard-modern-main-grid">
            <article className="dashboard-panel dashboard-limit-panel">
              <div className="dashboard-panel-heading">
                <div>
                  <span className="dashboard-panel-eyebrow">
                    ACOMPANHAMENTO
                  </span>
                  <h2>Seu limite mensal</h2>
                </div>
                <span className={`dashboard-status-pill ${alertLevel}`}>
                  {budget
                    ? alertLevel === 'safe'
                      ? 'Dentro do limite'
                      : alertLevel === 'attention'
                        ? 'Atenção'
                        : alertLevel === 'warning'
                          ? 'Quase no limite'
                          : 'Limite atingido'
                    : 'Sem orçamento'}
                </span>
              </div>

              {budget ? (
                <>
                  <div className="dashboard-limit-values">
                    <div>
                     <strong>{currency(paidExpenses)}</strong>
<span>Utilizado (despesas pagas)</span>
                    </div>
                    <div className="dashboard-limit-right">
                      <strong>{currency(spendingLimit)}</strong>
                      <span>Limite mensal</span>
                    </div>
                  </div>

                  <div className="dashboard-progress-track">
                    <div
                      className={`dashboard-progress-fill ${alertLevel}`}
                      style={{ width: `${progressPercentage}%` }}
                    />
                  </div>

                  <div className="dashboard-progress-caption">
                    <strong>
                      {usedPercentage.toFixed(1).replace('.', ',')}% utilizado
                    </strong>
                    <span>
                      {Math.max(100 - usedPercentage, 0)
                        .toFixed(1)
                        .replace('.', ',')}% restante do limite
                    </span>
                  </div>

                  <div className="dashboard-available-box">
                    <div className="dashboard-available-icon">
                      {availableLimit >= 0 ? (
                        <PiggyBank size={21} />
                      ) : (
                        <AlertTriangle size={21} />
                      )}
                    </div>
                    <div>
                      <span>
                        {availableLimit >= 0
                          ? 'Ainda disponível para gastar'
                          : 'Valor acima do limite'}
                      </span>
                      <strong
                        className={availableLimit < 0 ? 'negative' : ''}
                      >
                        {currency(Math.abs(availableLimit))}
                      </strong>
                    </div>
                  </div>

                  <div className={`dashboard-budget-alert ${alertLevel}`}>
                    {alertLevel === 'safe' ? (
                      <CheckCircle2 size={18} />
                    ) : (
                      <AlertTriangle size={18} />
                    )}
                    <span>{alertMessage}</span>
                  </div>
                </>
              ) : (
                <div className="dashboard-no-budget">
                  <PiggyBank size={32} />
                  <strong>Seu orçamento ainda não foi configurado</strong>
                  <p>
                    Defina seu limite mensal para acompanhar quanto pode gastar.
                  </p>
                  <button
                    type="button"
                    onClick={() => openSection('budget')}
                  >
                    Configurar meu orçamento
                    <ArrowUpRight size={16} />
                  </button>
                </div>
              )}
            </article>

            <article className="dashboard-panel dashboard-expenses-panel">
              <div className="dashboard-panel-heading">
                <div>
                  <span className="dashboard-panel-eyebrow">
                    DISTRIBUIÇÃO
                  </span>
                  <h2>Composição das despesas</h2>
                </div>
                <Receipt size={20} />
              </div>

              <div className="dashboard-expense-total">
                <strong>{currency(totalExpenses)}</strong>
                <span>Total considerado</span>
              </div>

              <div className="dashboard-expense-chart">
                <div
                  className="dashboard-expense-chart-fixed"
                  style={{ width: `${fixedPercentage}%` }}
                />
                <div
                  className="dashboard-expense-chart-variable"
                  style={{ width: `${variablePercentage}%` }}
                />
              </div>

              <div className="dashboard-chart-legend">
                <div>
                  <span className="dashboard-legend-dot fixed" />
                  <span>Despesas fixas</span>
                  <strong>{currency(fixedExpenses)}</strong>
                </div>
                <div>
                  <span className="dashboard-legend-dot variable" />
                  <span>Despesas variáveis</span>
                  <strong>{currency(variableExpenses)}</strong>
                </div>
              </div>

              <div className="dashboard-chart-note">
                <Repeat size={16} />
                <span>
                  Despesas fixas previstas e lançadas para este mês.
                </span>
              </div>
            </article>
          </section>

          <section className="dashboard-modern-lower-grid">
            <article className="dashboard-panel dashboard-daily-panel">
              <div className="dashboard-panel-heading">
                <div>
                  <span className="dashboard-panel-eyebrow">
                    PLANEJAMENTO DIÁRIO
                  </span>
                  <h2>Seu limite por dia</h2>
                </div>
                <CalendarDays size={20} />
              </div>

              {budget ? (
                <>
                  <div className="dashboard-daily-highlight">
                    <span>Limite diário médio</span>
                    <strong>{currency(dailyLimit)}</strong>
                  </div>

                  <div className="dashboard-daily-details">
                    <div>
                      <span>Dias do mês</span>
                      <strong>{daysInMonth}</strong>
                    </div>
                    <div>
                      <span>Dia atual</span>
                      <strong>{isCurrentMonth ? currentDay : '—'}</strong>
                    </div>
                    <div>
                      <span>
                        {isFutureMonth
                          ? 'Disponível por dia no planejamento'
                          : 'Disponível por dia até o fim do mês'}
                      </span>
                      <strong>{currency(recommendedDailyAmount)}</strong>
                    </div>
                  </div>

                  <p className="dashboard-panel-note">
                    O valor disponível por dia considera o saldo restante do
                    limite e os dias do período selecionado.
                  </p>
                </>
              ) : (
                <p className="dashboard-panel-empty">
                  Configure seu orçamento para visualizar seu limite diário.
                </p>
              )}
            </article>

            <article className="dashboard-panel dashboard-quick-panel">
              <div className="dashboard-panel-heading">
                <div>
                  <span className="dashboard-panel-eyebrow">
                    ACESSO RÁPIDO
                  </span>
                  <h2>O que deseja fazer?</h2>
                </div>
              </div>

              <button
                type="button"
                className="dashboard-quick-link"
                onClick={() => openSection('income')}
              >
                <span className="dashboard-quick-icon income">
                  <Plus size={19} />
                </span>
                <span>
                  <strong>Gerenciar rendas</strong>
                  <small>Adicionar ou editar fontes de renda</small>
                </span>
                <ArrowUpRight size={17} />
              </button>

              <button
                type="button"
                className="dashboard-quick-link"
                onClick={() => openSection('expenses')}
              >
                <span className="dashboard-quick-icon expense">
                  <Receipt size={19} />
                </span>
                <span>
                  <strong>Gerenciar despesas</strong>
                  <small>Registrar gastos fixos e variáveis</small>
                </span>
                <ArrowUpRight size={17} />
              </button>

              <button
                type="button"
                className="dashboard-quick-link"
                onClick={() => openSection('budget')}
              >
                <span className="dashboard-quick-icon budget">
                  <Settings size={19} />
                </span>
                <span>
                  <strong>Configurar orçamento</strong>
                  <small>Definir seu limite de gastos</small>
                </span>
                <ArrowUpRight size={17} />
              </button>
            </article>
          </section>

          <div className="dashboard-modern-footer">
            <span>Dados financeiros do período: {monthName}</span>
            <button
              type="button"
              className="dashboard-refresh"
              onClick={loadDashboard}
              disabled={loading}
            >
              <RefreshCw size={15} />
              {loading ? 'Atualizando...' : 'Atualizar informações'}
            </button>
          </div>
        </>
      )}

      {section === 'income' && (
        <IncomeStep
          onBack={returnToOverview}
          onContinue={returnToOverview}
          onDataChanged={loadDashboard}
        />
      )}

      {section === 'expenses' && (
        <ExpensesStep
          onBack={returnToOverview}
          onContinue={returnToOverview}
        />
      )}

      {section === 'budget' && (
        <BudgetStep
          monthlyIncome={monthlyIncome}
          onBack={returnToOverview}
          onContinue={returnToOverview}
        />
      )}
      {section === 'subscriptions' && isAdmin && (
  <AdminSubscriptions />
)}
    </main>
  )
}
