import { Component, type ReactNode } from 'react'
import { hydrateRoot } from 'react-dom/client'
import Cinema from './cinema'
import ErrorPage from './error'
import './styles'

class Boundary extends Component<{ children: ReactNode }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    if (this.state.failed) return <ErrorPage retry={() => location.reload()} />
    return this.props.children
  }
}

hydrateRoot(
  document.getElementById('cinema')!,
  <Boundary>
    <Cinema />
  </Boundary>,
)
