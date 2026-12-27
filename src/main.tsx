import React from 'react'
import ReactDOM from 'react-dom/client'
import { ucitajSadrzaj } from './data/sadrzaj'
import './styles.css'

const root = ReactDOM.createRoot(document.getElementById('root')!)

async function pokreni() {
  root.render(<p className="boot-message" role="status">Učitavam udžbenik…</p>)
  try {
    if (await ucitajSadrzaj() === 'bez-pristupa') {
      window.location.assign('/aktivacija?next=%2F')
      return
    }
    const { default: App } = await import('./App')
    root.render(<React.StrictMode><App /></React.StrictMode>)
  } catch {
    root.render(<div className="boot-message" role="alert">
      <p>Udžbenik se trenutačno ne može učitati. Provjerite internetsku vezu i pokušajte ponovno.</p>
      <button className="primary-button" onClick={() => void pokreni()}>Pokušaj ponovno</button>
    </div>)
  }
}

void pokreni()
