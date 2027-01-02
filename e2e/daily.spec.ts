import { expect, test } from '@playwright/test'

test.describe('daily loop', () => {
  test('plan, finish, look back and see the week', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Add four examples' }).click()
    await page.getByRole('group', { name: /^Energy/ }).getByRole('button', { name: '2' }).click()
    await page.getByRole('group', { name: /^Mood/ }).getByRole('button', { name: '2' }).click()

    const next = page.getByRole('region', { name: 'Do this next' })
    await expect(next).toContainText('Take a 20 minute walk')
    await expect(next).toContainText('may lift your mood')
    await next.getByRole('button', { name: 'Done' }).click()
    await expect(page.getByRole('region', { name: 'Done today' })).toContainText('Take a 20 minute walk')

    await page.getByLabel('What', { exact: true }).fill('Renew passport')
    await page.getByLabel('Due (optional)').fill('2020-01-01')
    await page.getByRole('button', { name: 'Add task' }).click()
    await expect(next).toContainText('Renew passport')
    await expect(next).toContainText('days late')

    await page.getByLabel('What went well?').fill('Good talk')
    await page.reload()
    await expect(page.getByLabel('What went well?')).toHaveValue('Good talk')

    await page.getByRole('tab', { name: 'Week' }).click()
    await expect(page.getByText('Went well: Good talk')).toBeVisible()
    await expect(page.getByText('“Renew passport” is past due')).toBeVisible()
  })

  test('times a task and learns how long it takes', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-10T09:00:00') })
    await page.goto('/')
    await page.getByLabel('Free time today').selectOption('240')
    const next = page.getByRole('region', { name: 'Do this next' })
    for (const title of ['One', 'Two', 'Three', 'Four']) {
      await page.getByLabel('What', { exact: true }).fill(title)
      await page.getByRole('button', { name: 'Add task' }).click()
    }
    for (let i = 0; i < 3; i++) {
      await next.getByRole('button', { name: 'Start timer' }).click()
      await page.clock.fastForward('20:00')
      await page.reload()
      await page.getByRole('button', { name: 'Pause' }).click()
      await page.clock.fastForward('50:00')
      await page.getByRole('button', { name: 'Resume' }).click()
      await page.clock.fastForward('25:00')
      await page.getByRole('button', { name: 'Finish' }).click()
    }
    await expect(page.getByLabel(/^Minutes it took/).first()).toHaveValue('45')
    await expect(next).toContainText('45 min · you guessed 30 min')
    await expect(page.getByText('usually take 1.5 times your guess')).toBeVisible()
    await page.getByRole('tab', { name: 'Week' }).click()
    await expect(page.getByText('You guessed 1 h 30 min and it took 2 h 15 min.')).toBeVisible()
  })

  test('fits a phone', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 })
    for (const tab of ['', '?tab=week', '?tab=overview', '?tab=sections', '?tab=integrations']) {
      await page.goto(`/${tab}`)
      const extra = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      )
      expect(extra, `sideways scroll on ${tab || 'today'}`).toBeLessThanOrEqual(0)
    }
  })
})
