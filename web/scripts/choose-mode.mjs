import assert from 'node:assert/strict';

export async function readMode(page) {
  return page.locator('#mode').evaluate(button=>button.value);
}

// Exercise the same two levels as a player, including while Wasm is loading.
export async function chooseMode(page,id) {
  const panel=page.locator('#panel[open]');
  await page.locator('#mode').click();
  if (['houseCup','promenadeCup','season'].includes(id)) {
    await panel.locator('[data-mode="cups"]').click();
  }
  await panel.locator(`[data-mode="${id}"]`).click();
  if (['special','grandPrix','timeTrial'].includes(id)) {
    // During loading the garage still accepts a mode without a course.
    const choice=panel.locator('button:is([data-stage],[data-chapter],[data-trial]):focus');
    if (await choice.count()) await choice.press('Enter');
  }
  await panel.waitFor({state:'hidden'});
  assert.equal(await readMode(page),id);
}
