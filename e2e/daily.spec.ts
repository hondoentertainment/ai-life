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
