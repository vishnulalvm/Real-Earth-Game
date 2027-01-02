/** The page "Make the game better": what the game is made of, each thing live in 3D, and how one's own AI makes it better for everybody. */
import { createRoot } from 'react-dom/client'
import { ai } from '../assets/link'
import { openAssets } from '../assets/shelf'
import { Better } from './app'

// The same link as in the game. What an AI makes meanwhile goes into "My assets", as it does there. Clothes wait for the game.
ai.start({ shelf: openAssets(), tell() {}, trouble() {}, where: () => null, wear: null, changed() {} })
createRoot(document.getElementById('better')!).render(<Better />)
