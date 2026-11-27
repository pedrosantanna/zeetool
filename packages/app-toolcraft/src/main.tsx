// Entry. `?render=` mounts the headless RenderView alone (no Toolcraft code, no runtime CSS);
// everything else mounts the shell. The shell is imported dynamically so the render page never loads it.
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

const root = createRoot(document.getElementById('root')!)

if (new URLSearchParams(location.search).has('render')) {
  void import('@zee-app/RenderView').then(({ RenderView }) => {
    root.render(
      <StrictMode>
        <RenderView />
      </StrictMode>,
    )
  })
} else {
  void Promise.all([import('./App'), import('./styles.css')]).then(([{ App }]) => {
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    )
  })
}
