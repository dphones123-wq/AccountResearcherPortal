import { AuthProvider } from './context/AuthContext'
import { StatusProvider } from './context/StatusContext'
import App from './App'

export default function HostedRoot() {
  return (
    <StatusProvider>
      <AuthProvider>
        <App />
      </AuthProvider>
    </StatusProvider>
  )
}
