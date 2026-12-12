import { Component, type ReactNode } from 'react'

// Sayfa parçası yüklenemezse (ağ kopması, yeni sürüm) boş ekran yerine sakin bir mesaj gösterir.
export default class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <section className="card">
        <p className="error">Sayfa yüklenemedi. Bağlantını kontrol edip yeniden yükle.</p>
        <button onClick={() => window.location.reload()}>Yeniden yükle</button>
      </section>
    )
  }
}
