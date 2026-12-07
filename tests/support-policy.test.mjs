import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  cleanExperience, freshExperience, markActive, markShown, recordLaunch, supportDue, welcomeQuiet,
  SUPPORT_AFTER_CONTRIBUTION_DAYS, WELCOME_QUIET_MS
} from '../src/shared/support-policy.ts'

const day = (s) => new Date(`${s}T12:00:00`)

test('not on the first day, even after several opens', () => {
  let x = freshExperience()
  x = recordLaunch(x, day('2026-12-01'))
  x = recordLaunch(x, day('2026-12-01'))
  assert.equal(supportDue(x, day('2026-12-01')), false)
})

test('a second open on a later day makes it due', () => {
  let x = recordLaunch(freshExperience(), day('2026-12-01'))
  x = recordLaunch(x, day('2026-12-03'))
  assert.equal(supportDue(x, day('2026-12-03')), true)
})

test('a week of watching days makes it due without a second open', () => {
  let x = recordLaunch(freshExperience(), day('2026-12-01'))
  for (let d = 1; d <= 7; d++) x = markActive(x, day(`2026-12-${String(d).padStart(2, '0')}`))
  // Same day twice counts once.
  x = markActive(x, day('2026-12-07'))
  assert.equal(x.activeDays, 7)
  assert.equal(supportDue(x, day('2026-12-01')), true)
})

test('after showing: back in 30 days, or 182 after Contribute', () => {
  const shown = markShown(freshExperience(), day('2026-12-01'))
  assert.equal(supportDue(shown, day('2026-12-30')), false)
  assert.equal(supportDue(shown, day('2026-12-31')), true)
  const paid = markShown(freshExperience(), day('2026-12-01'), true)
  assert.equal(paid.supportWaitDays, SUPPORT_AFTER_CONTRIBUTION_DAYS)
  assert.equal(supportDue(paid, day('2027-03-01')), false)
  assert.equal(supportDue(paid, day('2027-06-01')), true)
})

test('saved junk is cleaned, and the welcome keeps 12 hours clear', () => {
  assert.deepEqual(cleanExperience({ launches: -3, firstOpenDay: 'soon', supportWaitDays: 999 }), freshExperience())
  assert.equal(welcomeQuiet(null, 0), true)
  assert.equal(welcomeQuiet(1000, 1000 + WELCOME_QUIET_MS - 1), false)
  assert.equal(welcomeQuiet(1000, 1000 + WELCOME_QUIET_MS), true)
})
