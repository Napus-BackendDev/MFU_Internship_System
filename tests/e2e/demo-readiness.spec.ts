import { expect, test, type Locator, type Page } from '@playwright/test'

// Demo-readiness checks for the features changed in the 2026-11 round:
// Canva-style designer, image upload, shortcuts, light theme only, AI removal.

// 1x1 transparent PNG.
const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64'
)

async function openDesigner(page: Page): Promise<void> {
  await page.goto('/app/documents')
  await page.waitForLoadState('networkidle')
  await page.getByRole('button', { name: 'การจัดการเอกสาร' }).click()
  await page.getByRole('menuitem', { name: 'เปิดใน Designer' }).click()
  await expect(
    page.getByRole('button', { name: 'เผยแพร่แม่แบบ', exact: true })
  ).toBeVisible()
  await expect(page.locator('[data-element-id]').first()).toBeVisible()
}

function railButton(page: Page, name: string): Locator {
  return page
    .getByRole('navigation', { name: 'แผงเครื่องมือเอกสาร' })
    .getByRole('button', { name, exact: true })
}

test('DEMO-DES-01 designer opens with the Canva-style tool rail', async ({
  page
}) => {
  await openDesigner(page)
  for (const name of [
    'ข้อความ',
    'องค์ประกอบ',
    'ตาราง',
    'อัปโหลด',
    'พื้นหลัง',
    'เลเยอร์'
  ]) {
    await expect(railButton(page, name)).toBeVisible()
  }
  await railButton(page, 'อัปโหลด').click()
  await expect(railButton(page, 'อัปโหลด')).toHaveAttribute(
    'aria-pressed',
    'true'
  )
  await expect(page.getByText('ลากรูปมาวางที่นี่')).toBeVisible()
})

test('DEMO-DES-02 keyboard shortcuts add, undo, redo and delete elements', async ({
  page
}) => {
  await openDesigner(page)
  const elements = page.locator('[data-element-id]')
  const start = await elements.count()

  await page
    .getByTestId('studio-canvas-scroll')
    .click({ position: { x: 5, y: 5 } })
  await page.keyboard.press('t')
  await expect(elements).toHaveCount(start + 1)

  await page.keyboard.press('Control+z')
  await expect(elements).toHaveCount(start)

  await page.keyboard.press('Control+y')
  await expect(elements).toHaveCount(start + 1)

  await page.keyboard.press('r')
  await expect(elements).toHaveCount(start + 2)
  await page.keyboard.press('Delete')
  await expect(elements).toHaveCount(start + 1)
})

test('DEMO-DES-03 "?" opens the shortcut help and Escape closes it', async ({
  page
}) => {
  await openDesigner(page)
  await page
    .getByTestId('studio-canvas-scroll')
    .click({ position: { x: 5, y: 5 } })
  await page.keyboard.press('Shift+Slash')
  const help = page.getByRole('dialog', { name: 'คีย์ลัด' })
  await expect(help).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(help).toHaveCount(0)
  // The designer itself stays open after closing the help.
  await expect(
    page.getByRole('button', { name: 'เผยแพร่แม่แบบ', exact: true })
  ).toBeVisible()
})

test('DEMO-DES-04 −/+ steppers move the selected element', async ({ page }) => {
  await openDesigner(page)
  await page.locator('[data-element-id]').first().click()
  const xGroup = page.getByRole('group', { name: 'พิกัด X (px):' })
  const xInput = xGroup.locator('input')
  await expect(xInput).toBeVisible()
  const before = Number(await xInput.inputValue())

  await xGroup.getByRole('button', { name: 'เพิ่มพิกัด X (px):' }).click()
  await expect(xInput).toHaveValue(String(before + 1))
  await xGroup.getByRole('button', { name: 'ลดพิกัด X (px):' }).click()
  await expect(xInput).toHaveValue(String(before))

  await xInput.focus()
  await page.keyboard.press('Shift+ArrowUp')
  await expect(xInput).toHaveValue(String(before + 10))
})

test('DEMO-DES-05 image upload works without a licence source and is placed on the page', async ({
  page
}) => {
  let uploadBody = ''
  await page.route('**/api/v2/document-assets', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback()
    uploadBody = route.request().postDataBuffer()?.toString('utf8') ?? ''
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({
        id: 'asset-demo',
        key: 'document-assets/demo-emblem.png',
        assetType: 'emblem',
        originalName: 'demo-emblem.png',
        contentType: 'image/png',
        size: PNG_1X1.byteLength,
        status: 'active'
      })
    })
  })
  await page.route('**/api/v2/document-assets/preview**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        dataUrl: `data:image/png;base64,${PNG_1X1.toString('base64')}`
      })
    })
  )

  await openDesigner(page)
  const elements = page.locator('[data-element-id]')
  const start = await elements.count()

  await railButton(page, 'อัปโหลด').click()
  await page.locator('input[type="file"][accept*="image/jpeg"]').setInputFiles({
    name: 'demo-emblem.png',
    mimeType: 'image/png',
    buffer: PNG_1X1
  })

  const uploadButton = page.getByRole('button', { name: 'อัปโหลดและใช้งาน' })
  await expect(page.getByPlaceholder('ที่มาสิทธิ์ (ไม่บังคับ)')).toHaveValue('')
  // Only the rights confirmation is required.
  await expect(uploadButton).toBeDisabled()
  await page.getByText('ยืนยันว่ามีสิทธิ์ใช้ไฟล์นี้ในเอกสารทางการ').click()
  await expect(uploadButton).toBeEnabled()

  const request = page.waitForRequest(
    (req) => req.method() === 'POST' && req.url().endsWith('/document-assets')
  )
  await uploadButton.click()
  await request

  await expect(page.getByText('ลงทะเบียนรูปภาพส่วนตัวแล้ว')).toBeVisible()
  await expect(elements).toHaveCount(start + 1)
  expect(uploadBody).toContain('name="rightsBasis"')
  expect(uploadBody).toContain('ผู้อัปโหลดยืนยันสิทธิ์ใช้งานไฟล์ในเอกสารทางการ')
  expect(uploadBody).toContain('name="rightsConfirmed"')
  expect(uploadBody).toContain('name="assetType"')
})

test('DEMO-UI-01 the system stays in light theme even when the OS prefers dark', async ({
  page
}) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/app/documents')
  await page.waitForLoadState('networkidle')
  await expect(page.locator('html')).not.toHaveClass(/\bdark\b/)
  await expect(
    page.getByRole('button', { name: /โหมดมืด|dark mode|color mode/i })
  ).toHaveCount(0)
})

test('DEMO-UI-02 AI settings are removed from the menu and the route', async ({
  page
}) => {
  await page.goto('/app/documents')
  await page.waitForLoadState('networkidle')
  await expect(page.getByRole('link', { name: /\bAI\b/ })).toHaveCount(0)

  const response = await page.goto('/app/settings/ai')
  expect(response?.status()).toBe(404)
})

test('DEMO-ALERT-01 a failed upload shows a red alert with the error code and request ID', async ({
  page
}) => {
  await page.route('**/api/v2/document-assets', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback()
    await route.fulfill({
      status: 422,
      contentType: 'application/json',
      body: JSON.stringify({
        error: {
          code: 'DOCUMENT_ASSET_SIZE_INVALID',
          message: 'File too large',
          details: {},
          requestId: 'req-demo-422'
        }
      })
    })
  })
  await openDesigner(page)
  await railButton(page, 'อัปโหลด').click()
  await page.locator('input[type="file"][accept*="image/jpeg"]').setInputFiles({
    name: 'demo-emblem.png',
    mimeType: 'image/png',
    buffer: PNG_1X1
  })
  await page.getByText('ยืนยันว่ามีสิทธิ์ใช้ไฟล์นี้ในเอกสารทางการ').click()
  await page.getByRole('button', { name: 'อัปโหลดและใช้งาน' }).click()

  const alert = page
    .locator('[data-slot="root"], li[role="status"], [role="alert"], li')
    .filter({ hasText: 'DOCUMENT_ASSET_SIZE_INVALID' })
    .first()
  await expect(alert).toBeVisible()
  await expect(alert).toContainText('ไฟล์ต้องมีขนาดไม่เกิน 8 MB')
  await expect(alert).toContainText('req-demo-422')
  // Only one alert for one failed action.
  await expect(page.getByText('DOCUMENT_ASSET_SIZE_INVALID')).toHaveCount(1)
})

test('DEMO-ALERT-02 a non-image file is refused with a red alert', async ({
  page
}) => {
  await openDesigner(page)
  await railButton(page, 'อัปโหลด').click()
  await page.locator('input[type="file"][accept*="image/jpeg"]').setInputFiles({
    name: 'notes.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('not an image')
  })
  const alert = page
    .getByLabel('Notifications (F8)')
    .getByText(/UPLOAD_NOT_AN_IMAGE/)
  await expect(alert).toBeVisible()
  await expect(alert).toContainText('notes.txt')
})

test('DEMO-ALERT-03 a successful publish shows exactly one green alert', async ({
  page
}) => {
  await openDesigner(page)
  await page.getByRole('button', { name: 'เผยแพร่แม่แบบ', exact: true }).click()
  await page
    .getByRole('dialog', { name: 'ยืนยันเผยแพร่แม่แบบ', exact: true })
    .getByRole('button', { name: 'ยืนยัน', exact: true })
    .click()
  await expect(
    page.getByText('เผยแพร่แม่แบบแล้ว', { exact: true })
  ).toBeVisible()
  // The shared alert must not add a second, generic message.
  await page.waitForTimeout(800)
  await expect(page.getByText('ดำเนินการสำเร็จ', { exact: true })).toHaveCount(
    0
  )
})
