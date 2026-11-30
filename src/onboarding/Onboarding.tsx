
import { useState } from 'react'

interface OnboardingProps {
  nome?: string
  onStart: () => void
  onLogout: () => void
}

export default function Onboarding({
  nome,
  onStart,
  onLogout,
}: OnboardingProps) {
  const [hover, setHover] = useState(false)

  return (
    <div className="onboarding-container">
      <div className="onboarding-card">

        <div className="onboarding-brand">
          <div className="onboarding-logo">S</div>
          <span>SaldoCerto</span>
          <span className="onboarding-version">2.0</span>
        </div>

        <div className="onboarding-progress">
          <div className="progress-step active"></div>
          <div className="progress-step"></div>
          <div className="progress-step"></div>
          <div className="progress-step"></div>
        </div>

        <div className="onboarding-content">

          <div className="onboarding-icon">
            <span>💰</span>
          </div>

          <span className="onboarding-label">
            SEU NOVO COMEÇO
          </span>

          <h1>
            {nome ? `Olá, ${nome}!` : 'Vamos organizar sua vida financeira?'}
          </h1>

          <p className="onboarding-description">
            Ter controle sobre seu dinheiro não precisa ser complicado.
            Vamos conhecer sua realidade financeira e criar um planejamento
            que faça sentido para você.
          </p>

          <div className="onboarding-benefits">

            <div className="benefit-item">
              <span className="benefit-icon">📊</span>
              <div>
                <strong>Entenda seu dinheiro</strong>
                <small>Descubra para onde sua renda está indo.</small>
              </div>
            </div>

            <div className="benefit-item">
              <span className="benefit-icon">🎯</span>
              <div>
                <strong>Defina seus objetivos</strong>
                <small>Planeje suas conquistas e sonhos.</small>
              </div>
            </div>

            <div className="benefit-item">
              <span className="benefit-icon">🛡️</span>
              <div>
                <strong>Tenha mais segurança</strong>
                <small>Construa uma reserva para imprevistos.</small>
              </div>
            </div>

          </div>

          <button
            type="button"
            className="onboarding-start-button"
            onClick={onStart}
            onMouseEnter={() => setHover(true)}
            onMouseLeave={() => setHover(false)}
            style={{
              transform: hover ? 'translateY(-2px)' : 'translateY(0)',
            }}
          >
            Começar meu planejamento
            <span>→</span>
          </button>

          <button
            type="button"
            className="back-button"
            onClick={onLogout}
          >
            Sair da conta
          </button>

          <div className="onboarding-footer">
            <span>🔒</span>
            Seus dados financeiros são privados e seguros.
          </div>

        </div>
      </div>
    </div>
  )
}
