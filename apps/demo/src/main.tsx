import { createRoot } from 'react-dom/client'
import { GameShelf } from '@star/phone-games'

/**
 * Standalone demo — no host personas.
 * Inject custom seats from a host app via:
 *
 *   <GameShelf personas={[{ id: 'alice', name: 'Alice', … }]} />
 *
 * Or use the hub “添加人设” flow to try local personas.
 */
createRoot(document.getElementById('root')!).render(
  <GameShelf humanSeat={{ displayName: '你' }} defaultSeatCount={2} slotId="rummikub:demo" />,
)
