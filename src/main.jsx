import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './beta.css'
import App from './App.jsx'
import AuthProvider from './auth/AuthProvider.jsx'
import { hasAuthCallbackParams, consumeAuthCallback } from './auth/authBoot.js'

// An auth callback (#access_token=… / #error=…) is consumed BEFORE React
// renders, because the app owns the URL hash (#config= share links) — see
// src/auth/authBoot.js. Every other boot renders immediately and loads the
// auth client lazily. The race + catch guarantee the app ALWAYS renders, even
// if the auth chunk or the network hangs.
async function boot() {
  const reviewBuild = import.meta.env.DEV || import.meta.env.PLAYMINT_REVIEW_ROUTES
  const artRoute = reviewBuild && /^\/art-play\/(quest|runner|arena)\/?$/.exec(location.pathname)
  if (artRoute || import.meta.env.PLAYMINT_PRIVATE_ART_BUILD) {
    const root = createRoot(document.getElementById('root'))
    if (artRoute) {
      try {
        const { loadArtTrial } = await import('./game/artTrial/load.js')
        await loadArtTrial(artRoute[1], location.hash.slice(1))
        const { default: VisualQualityReview } = await import('./devtools/VisualQualityReview.jsx')
        root.render(<AuthProvider><VisualQualityReview playMode={artRoute[1]} /></AuthProvider>)
        return
      } catch {
        // Only a valid private link can open this comparison.
      }
    }
    root.render(<main className="pm-game-entry">Ouvre le lien privé complet de cette Preview.</main>)
    return
  }
  const betaPlay = reviewBuild && /^\/beta-play\/(runner|quest|arena)(?:\/([0-9a-f]{64}))?\/?$/.exec(location.pathname)
  if (betaPlay) {
    const [, mode, secret] = betaPlay
    if (mode === 'quest' && secret) {
      try {
        const { loadQuestSkins } = await import('./game/questPreview/skins.js')
        await loadQuestSkins(secret)
      } catch {
        console.warn('Using built-in Quest artwork')
      }
    }
    const { default: VisualQualityReview } = await import('./devtools/VisualQualityReview.jsx')
    createRoot(document.getElementById('root')).render(<AuthProvider><VisualQualityReview playMode={mode} /></AuthProvider>)
    return
  }
  if (reviewBuild && /^\/victory-audio-review\/?$/.test(window.location.pathname)) {
    const { default: VictoryAudioReview } = await import('./devtools/VictoryAudioReview.jsx')
    createRoot(document.getElementById('root')).render(<VictoryAudioReview />)
    return
  }
  if (reviewBuild && /^\/gemini-trial-review\/?$/.test(window.location.pathname)) {
    const { default: GeminiTrialReview } = await import('./devtools/GeminiTrialReview.jsx')
    createRoot(document.getElementById('root')).render(<GeminiTrialReview />)
    return
  }
  if (reviewBuild && /^\/visual-quality-review\/?$/.test(window.location.pathname)) {
    const { default: VisualQualityReview } = await import('./devtools/VisualQualityReview.jsx')
    createRoot(document.getElementById('root')).render(<VisualQualityReview />)
    return
  }
  if (reviewBuild && /^\/boss-review\/?$/.test(window.location.pathname)) {
    const { default: BossReview } = await import('./devtools/BossReview.jsx')
    createRoot(document.getElementById('root')).render(<BossReview />)
    return
  }
  if (reviewBuild && /^\/loot-review\/?$/.test(window.location.pathname)) {
    const { default: LootReview } = await import('./devtools/LootReview.jsx')
    createRoot(document.getElementById('root')).render(<LootReview />)
    return
  }
  if (reviewBuild && /^\/terrain-review\/?$/.test(window.location.pathname)) {
    const { default: TerrainReview } = await import('./devtools/TerrainReview.jsx')
    createRoot(document.getElementById('root')).render(<TerrainReview />)
    return
  }
  if (reviewBuild && /^\/enemy-review\/?$/.test(window.location.pathname)) {
    const { default: EnemyReview } = await import('./devtools/EnemyReview.jsx')
    createRoot(document.getElementById('root')).render(<EnemyReview />)
    return
  }
  if (reviewBuild && window.location.pathname === '/melee-preview') {
    const { default: MeleePreview } = await import('./devtools/MeleePreview.jsx')
    createRoot(document.getElementById('root')).render(<MeleePreview />)
    return
  }
  if (reviewBuild && window.location.pathname === '/audio-arena-review') {
    const { default: AudioArenaReview } = await import('./devtools/AudioArenaReview.jsx')
    createRoot(document.getElementById('root')).render(<AudioArenaReview />)
    return
  }
  // Developer tool: /?calibrate=ground runs the real ground-gate review on labelled fixtures.
  // It is a separate root (no app, no auth) and spends vision calls only when its button is pressed.
  if (new URLSearchParams(window.location.search).get('calibrate') === 'ground-gen') {
    const { default: GroundGen } = await import('./devtools/GroundGen.jsx')
    createRoot(document.getElementById('root')).render(<GroundGen />)
    return
  }
  if (new URLSearchParams(window.location.search).get('calibrate') === 'ground') {
    const { default: GroundCalibration } = await import('./devtools/GroundCalibration.jsx')
    createRoot(document.getElementById('root')).render(<GroundCalibration />)
    return
  }
  if (hasAuthCallbackParams()) {
    try {
      await consumeAuthCallback()
    } catch (err) {
      console.warn('[AUTH] callback handling failed:', err?.message || err)
    }
  }

  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <AuthProvider>
        <App />
      </AuthProvider>
    </StrictMode>,
  )
}

boot()
