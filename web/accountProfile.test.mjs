import assert from 'node:assert/strict'
import test from 'node:test'
import { readAccountProfile, saveAccountProfile } from './src/accountProfile.js'

const makeStorage = () => {
  const entries = new Map()
  return { getItem: key => entries.get(key), setItem: (key, value) => entries.set(key, value) }
}

test('profiles are saved separately for each account and can be reset', () => {
  const storage = makeStorage()
  const defaults = { nickname: '', avatar: '' }
  assert.deepEqual(readAccountProfile('one', storage), defaults)
  assert.deepEqual(saveAccountProfile('one', { nickname: '  单词猎人  ', avatar: 'fox' }, storage),
    { nickname: '单词猎人', avatar: 'fox' })
  assert.deepEqual(readAccountProfile('one', storage), { nickname: '单词猎人', avatar: 'fox' })
  assert.deepEqual(readAccountProfile('two', storage), defaults)
  saveAccountProfile('one', defaults, storage)
  assert.deepEqual(readAccountProfile('one', storage), defaults)
})

test('invalid nickname and avatar are rejected; broken stored values fall back', () => {
  const storage = makeStorage()
  assert.throws(() => saveAccountProfile('one', { nickname: 'x'.repeat(25), avatar: '' }, storage), /24/)
  assert.throws(() => saveAccountProfile('one', { nickname: 'name', avatar: 'unknown' }, storage), /头像/)
  assert.deepEqual(readAccountProfile('one', { getItem: () => 'broken' }), { nickname: '', avatar: '' })
})
