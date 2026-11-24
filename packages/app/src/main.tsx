import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { RenderView } from './RenderView'
import './styles.css'

const params = new URLSearchParams(location.search)
// Dev-only UI gallery (`/?ui=gallery`); the DEV guard lets production builds drop the chunk.
const Gallery = import.meta.env.DEV ? lazy(() => import('./ui/Gallery').then((m) => ({ default: m.Gallery }))) : null

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {Gallery && params.get('ui') === 'gallery' ? (
      <Suspense fallback={null}>
        <Gallery />
      </Suspense>
    ) : params.has('render') ? (
      <RenderView />
    ) : (
      <App />
    )}
  </StrictMode>,
)
