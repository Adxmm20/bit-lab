import { LEVELS } from './game/levels'
import { getBrowserStorage } from './game/progress'
import { LevelScreen } from './screens/LevelScreen'
import './styles/tokens.css'

function App() {
  return <LevelScreen level={LEVELS[0]} storage={getBrowserStorage() ?? undefined} />
}

export default App
