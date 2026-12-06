import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App'
import { PROGRESS_KEY } from './game/progress'
import { LEVELS } from './game/levels'

/** Wire the level-1 switch straight to the bulb. */
async function buildDirectWire(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByLabelText('output pin A'))
  await user.click(screen.getByLabelText('input pin Y'))
}

beforeEach(() => {
  window.localStorage.clear()
})

describe('App', () => {
  it('opens on the title screen with no saved progress', async () => {
    const user = userEvent.setup()
    render(<App />)

    expect(screen.getByRole('heading', { name: 'Bit Lab' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /continue/i })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Play' }))

    expect(
      screen.getByRole('heading', { name: /level 1: light it up/i }),
    ).toBeInTheDocument()
  })

  it('continues into the level map with saved progress', async () => {
    window.localStorage.setItem(
      PROGRESS_KEY,
      JSON.stringify({
        version: 1,
        levels: { 'light-it-up': { stars: 3, bestGates: 0 } },
      }),
    )
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: /continue/i }))

    expect(screen.getByRole('heading', { name: /choose a level/i })).toBeInTheDocument()
    expect(screen.getByLabelText('3 stars')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /the inverter/i }))

    expect(
      screen.getByRole('heading', { name: /level 2: the inverter/i }),
    ).toBeInTheDocument()
  })

  it('saves a solve, unlocks the next level and updates the map', async () => {
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Play' }))
    await buildDirectWire(user)
    await user.click(screen.getByRole('button', { name: /run/i }))
    await screen.findByLabelText('Level solved')

    expect(JSON.parse(window.localStorage.getItem(PROGRESS_KEY)!)).toEqual({
      version: 1,
      levels: { 'light-it-up': { stars: 3, bestGates: 0 } },
    })

    await user.click(screen.getByRole('button', { name: /next/i }))
    expect(
      screen.getByRole('heading', { name: /level 2: the inverter/i }),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /all levels/i }))

    expect(screen.getByRole('heading', { name: /choose a level/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /the inverter/i })).toBeEnabled()
    expect(screen.getByLabelText('3 stars')).toBeInTheDocument()
  })

  it('sends a player who has finished everything to the level map', async () => {
    const levels = Object.fromEntries(
      LEVELS.map(level => [level.id, { stars: 3, bestGates: 0 }]),
    )
    window.localStorage.setItem(PROGRESS_KEY, JSON.stringify({ version: 1, levels }))
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Play' }))

    expect(screen.getByRole('heading', { name: /choose a level/i })).toBeInTheDocument()
  })

  it('opens the sandbox from the map without touching progress', async () => {
    const saved = JSON.stringify({
      version: 1,
      levels: { 'four-bit-adder': { stars: 1, bestGates: 4 } },
    })
    window.localStorage.setItem(PROGRESS_KEY, saved)
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: /continue/i }))
    await user.click(screen.getByRole('button', { name: /sandbox/i }))

    expect(screen.getByRole('heading', { name: /sandbox/i })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^run$/i })).not.toBeInTheDocument()
    expect(window.localStorage.getItem(PROGRESS_KEY)).toBe(saved)
  })
})
