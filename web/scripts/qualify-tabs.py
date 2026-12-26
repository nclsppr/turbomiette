"""Verify an actual background/foreground transition with Chrome's WebDriver."""
import json
import os
import sys
import time
from pathlib import Path

from selenium import webdriver
from selenium.webdriver.common.action_chains import ActionChains
from selenium.webdriver.common.by import By
from selenium.webdriver.common.keys import Keys
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import WebDriverWait


def check_tabs(driver, report):
    driver.get(report["url"])
    wait = WebDriverWait(driver, 90)
    go = wait.until(EC.element_to_be_clickable((By.ID, "go")))
    driver.find_element(By.ID, "mode").click()
    wait.until(EC.element_to_be_clickable(
        (By.CSS_SELECTOR, '#panel[open] [data-mode="timeTrial"]')
    )).click()
    wait.until(EC.element_to_be_clickable(
        (By.CSS_SELECTOR, '#panel[open] [data-trial="breakfast"]')
    )).click()
    wait.until(EC.invisibility_of_element_located((By.CSS_SELECTOR, '#panel[open]')))
    assert driver.find_element(By.ID, "mode").get_property("value") == "timeTrial"
    go.click()
    wait.until(lambda wd: wd.find_element(By.ID, "hud-time").text not in ("", "0:00.0"))
    driver.execute_script("""
      window.tabTransitions = [];
      document.addEventListener('visibilitychange', () => window.tabTransitions.push({
        state:document.visibilityState, clock:document.getElementById('hud-time').textContent
      }));
    """)
    race_tab = driver.current_window_handle
    ActionChains(driver).key_down(Keys.SPACE).perform()
    def meter(wd):
        return float(wd.find_element(By.ID, "meter").get_property("value"))

    wait.until(lambda wd: meter(wd) < .93)
    driver.switch_to.new_window("tab")
    time.sleep(1)
    driver.switch_to.window(race_tab)
    # WebDriver's .text includes CSS text-transform on the Studio headings.
    heading = wait.until(EC.visibility_of_element_located(
        (By.CSS_SELECTOR, '#panel[open][data-kind="pause"] #panel-title')
    ))
    report["pauseTitle"] = heading.text
    assert report["pauseTitle"].casefold() == "en pause", report["pauseTitle"]
    transitions = driver.execute_script("return window.tabTransitions")
    assert [entry["state"] for entry in transitions] == ["hidden", "visible"], transitions
    paused = driver.find_element(By.ID, "hud-time").text
    assert all(entry["clock"] == paused for entry in transitions), (transitions, paused)
    charge = meter(driver)
    driver.find_element(By.CSS_SELECTOR, "#panel-actions button").click()
    # No keyup is sent until the race has resumed and the turbo is charging again.
    # A lingering key would immediately spend the charge.
    wait.until(lambda wd: meter(wd) >= charge + .02 and wd.find_element(By.ID, "hud-time").text != paused)
    report.update(transitions=transitions, chargeAtPause=charge, chargeAfterResume=meter(driver))
    ActionChains(driver).key_up(Keys.SPACE).perform()


if __name__ == "__main__":
    site, output = sys.argv[1:]
    output = Path(output)
    output.mkdir(parents=True, exist_ok=True)
    options = webdriver.ChromeOptions()
    options.add_argument("--window-size=640,540")
    if not os.environ.get("BROWSER_QA_DISPLAY"):
        options.add_argument("--headless=new")
    if os.environ.get("BROWSER_QA_SOFTWARE"):
        options.add_argument("--use-angle=swiftshader")
        options.add_argument("--enable-unsafe-swiftshader")
    report = {"url": site, "pass": False}
    driver = None
    try:
        driver = webdriver.Chrome(options=options)
        report["chrome"] = driver.capabilities["browserVersion"]
        check_tabs(driver, report)
        report["pass"] = True
        print(json.dumps(report))
    except Exception as error:
        report["error"] = str(error)
        if driver is not None:
            driver.save_screenshot(str(output / "chrome-tabs-failure.png"))
        raise
    finally:
        (output / "chrome-tabs.json").write_text(json.dumps(report, indent=2) + "\n")
        if driver is not None:
            driver.quit()
