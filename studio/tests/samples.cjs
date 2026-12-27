const run = require('./view.cjs')
const fs = require('node:fs')
run(async (w, snap, size) => {
  const suffix = process.argv[2] || 'new'
  await w.locator('.variant img').last().waitFor()
  await snap('gallery-' + suffix)
  for (const i of [0, 1, 2, 3, 4, 6, 8, 11]) {
    await w.locator('.variant').nth(i).click()
    const data = await w.locator('.config img').getAttribute('src')
    fs.writeFileSync('../' + suffix + i + '.png', Buffer.from(data.split(',')[1], 'base64'))
  }
  for (const [j, n] of [
    'Иванов Александр Сергеевич',
    'Петрова Дарья Олеговна',
    'Громов Тимур Вадимович',
  ].entries()) {
    await w.locator('#fio').fill(n)
    await w.waitForTimeout(540)
    await w.locator('.grid').screenshot({ path: '../' + suffix + '-g' + j + '.png', scale: 'css' })
  }
}, 'sampletest')
