import { LEVELS } from './game/levels'
import { LevelScreen } from './screens/LevelScreen'
import './styles/tokens.css'

function App() {
  return <LevelScreen level={LEVELS[0]} />
}

export default App
