import assert from 'node:assert/strict'
import test from 'node:test'
import { nextOpening } from './src/dailyEncouragement.js'

const makeStorage = () => {
  const values = new Map()
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  }
}

test('seven weekdays have separate sets of eight openings and rotate on each launch', () => {
  const storage = makeStorage()
  const allMessages = new Set()
  for (let day = 23; day <= 29; day++) {
    const date = new Date(2026, 10, day, 21, 0)
    const messages = Array.from({ length: 8 }, () => nextOpening(date, storage))
    assert.equal(new Set(messages).size, 8)
    for (const message of messages) {
      assert.ok(message.trim())
      assert.ok(!allMessages.has(message))
      allMessages.add(message)
    }
    assert.equal(nextOpening(date, storage), messages[0])
  }
  assert.equal(allMessages.size, 56)
})

test('returning to the same weekday continues its own rotation', () => {
  const storage = makeStorage()
  const first = nextOpening(new Date(2026, 10, 23), storage)
  nextOpening(new Date(2026, 10, 24), storage)
  assert.notEqual(nextOpening(new Date(2026, 10, 30), storage), first)
})
