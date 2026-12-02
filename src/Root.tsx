import { lazy } from 'react'

// VITE_LOCAL_MODE=1 builds the single-user local edition (served from the
// rep's laptop by prospect-research/local/server.mjs). Lazy imports keep the
// hosted app's Supabase, auth and Worker status code out of that build, and the
// local code out of the hosted one's startup path.
export const LOCAL_MODE = import.meta.env.VITE_LOCAL_MODE === '1'

export default lazy(() => LOCAL_MODE ? import('./local/LocalApp') : import('./HostedRoot'))
