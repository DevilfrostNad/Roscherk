const run = require('./view.cjs')
const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')
run(async (w, snap, size, app) => {
  const dest = path.resolve('../exports')
  fs.mkdirSync(dest, {recursive:true})
  w.on('dialog', async (d) => {
    console.log('dialog', d.message())
    await d.accept()
  })
  await app.evaluate(({ dialog }, dest) => {
    dialog.showSaveDialog = async (win, options) => ({
      canceled: false,
      filePath: dest + '/' + options.defaultPath,
    })
  }, dest)
  const bt = (name) => w.getByRole('button', { name, exact: true }).filter({ visible: true }).first()
  const click = async (n) => bt(n).click()
  const idle = async () => {
    await w.waitForTimeout(140)
    await w.locator('.wait').waitFor({ state: 'hidden', timeout: 120000 })
  }
  await snap('home')
  await size(1000, 680)
  await snap('small')
  await size(1360, 820)
  await w.locator('#fio').fill('Лаврова Ольга Семёновна')
  await w.waitForTimeout(420)
  await click('Вариант 7')
  await click('Скачать PNG')
  await idle()
  await click('Сохранить в библиотеку')
  await idle()
  await click('Библиотека')
  await snap('library')
  await click('Создание')
  const set = process.argv.slice(2)
  const names = set.length
    ? set
    : ['word.pdf', 'word.docx', 'table.xlsx', 'test.png', 'test.jpg', 'word.doc', 'table.xls', 'rot.pdf']
  const input = w.locator('header input[type=file]')
  const report = setInterval(async () => {
    try {
      console.log('progress', await w.locator('.wait').innerText({ timeout: 500 }))
    } catch {}
  }, 3500)
  report.unref()
  await input.setInputFiles(names.map((s) => path.resolve('../fixtures/' + s)))
  await idle()
  clearInterval(report)
  console.log((await w.locator('body').innerText()).slice(-650))
  const sel = w.locator('.filebar select')
  const count = await sel.locator('option').count()
  assert.equal(count, names.length)
  const exportAs = async (f) => {
    await click('Экспорт')
    await w.locator('.dialog').getByRole('button', { name: f, exact: true }).click()
    await click('Сохранить ' + f)
    await idle()
    console.log('export', f, (await w.locator('.toast').allTextContents()).join(''))
    if (await w.locator('.dialog').count()) await click('Закрыть')
  }
  for (let j = 0; j < count; j++) {
    const name = names[j],
      fmt = name.split('.').pop().toUpperCase()
    console.log('testing', name)
    await sel.selectOption({ index: j })
    await idle()
    await w.locator('.paper canvas').waitFor()
    await w.waitForFunction(() => document.querySelector('.paper canvas').style.opacity === '1')
    if (['word.pdf', 'word.docx', 'word.doc'].includes(name)) {
      await click('Найти поля подписи')
      await idle()
      console.log('found', await w.locator('.marks button').count())
      if ((await w.locator('.marks button').count()) === 0) await click('Вставить подпись')
    } else await click('Вставить подпись')
    if (j === 0 || fmt === 'XLSX') await snap('doc' + j)
    if (j === 0) {
      await click('Сегодняшняя дата')
      await click('Дублировать')
      await click('Отменить')
      await click('Повторить')
      await w.locator('.marks button').last().click()
      await click('Удалить')
      await click('Создать шаблон')
      await w.locator('.dialog input').fill('Пример')
      await click('Сохранить')
      await idle()
      await click('Вперёд')
      await idle()
      await click('Назад')
      await idle()
    }
    if (name === 'rot.pdf') await click('На все страницы')
    if (fmt.startsWith('XLS')) {
      await w.locator('.props input').first().focus()
      await w.keyboard.press('Home')
      for (let z = 0; z < 16; z++) await w.keyboard.press('ArrowRight')
      const pt = await w.locator('.paper').boundingBox()
      const mark = await w.locator('.mark').first().boundingBox()
      await w.mouse.move(mark.x + mark.width / 2, mark.y + mark.height / 2)
      await w.mouse.down()
      await w.mouse.move(pt.x + pt.width * 0.66, pt.y + pt.height * 0.75, { steps: 5 })
      await w.mouse.up()
    }
    if (name.startsWith('test')) {
      const mark = await w.locator('.mark').first().boundingBox()
      await w.mouse.move(mark.x + mark.width / 2, mark.y + mark.height / 2)
      await w.mouse.down()
      await w.mouse.move(mark.x + mark.width / 2 + 73, mark.y + mark.height / 2 + 55, { steps: 7 })
      await w.mouse.up()
      await w.locator('.props input').nth(1).focus()
      await w.keyboard.press('ArrowRight')
    }
    await exportAs(fmt)
  }
  if (count > 1) {
    await click('Экспорт')
    await w.locator('.dialog select').selectOption('batch')
    await click('Сохранить ZIP')
    await idle()
  }
  await click('Защита библиотеки')
  await w.locator('.dialog input').first().fill('testpassword')
  await w.locator('.dialog input').last().fill('testpassword')
  await click('Установить пароль')
  await idle()
  await click('Защита библиотеки')
  await click('Заблокировать сейчас')
  await bt('Разблокировать').waitFor()
  await w.locator('.dialog input').first().fill('errorwrong')
  await click('Разблокировать')
  await w.locator('.dialog .danger').waitFor()
  await w.locator('.dialog input').first().fill('testpassword')
  await click('Разблокировать')
  await click('Библиотека')
  assert.equal(await w.locator('.cards section').count(), 1)
  console.log('vault pass', fs.readdirSync(dest))
}, 'test-' + Date.now()).catch((e) => {
  console.error(e)
  process.exitCode = 1
})
