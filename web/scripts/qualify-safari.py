"""Drive the public Turbo Miette game with Apple's Safari WebDriver."""
import json
import os
import platform
import re
import time
from pathlib import Path

from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.safari.service import Service
from selenium.webdriver.support.ui import WebDriverWait
from safari_release import read_public_revision

SITE = "https://turbomiette.com/"
OUTPUT = Path(".build/safari-public-race")


def qualify(driver, report):
    driver.set_window_size(1024, 720)
    driver.set_page_load_timeout(90)
    driver.get(report["url"])
    # All interactions use ordinary frontend actions. The demo supplies only driving input.
    wait = WebDriverWait(driver, 90)
    wait.until(lambda wd: wd.find_element(By.ID, "go").text == "Prendre le départ")
    driver.find_element(By.CSS_SELECTOR, '#drivers [data-id="lola"]').click()
    driver.find_element(By.CSS_SELECTOR, '#tracks [data-id="breakfast"]').click()
    shortcut = driver.find_element(By.ID, "switch-tracks")
    shortcut.click()
    stages = driver.find_elements(By.CSS_SELECTOR, "#tracks button:enabled")
    report["specials"] = [stage.get_attribute("data-course") for stage in stages]
    assert report["specials"] == ["seau-express", "grand-detour", "etoile-polaire"]
    stages[-1].click()
    shortcut.click()
    assert len(driver.find_elements(By.CSS_SELECTOR, "#tracks button:enabled")) == 6
    assert driver.find_element(By.CSS_SELECTOR, '#tracks [aria-pressed="true"]').get_attribute("data-course") == "breakfast"
    sound = driver.find_element(By.ID, "sound")
    if sound.is_selected():
        sound.click()
    driver.save_screenshot(str(OUTPUT / "garage.png"))
    started = time.monotonic()
    driver.find_element(By.ID, "go").click()
    wait.until(lambda wd: wd.find_element(By.ID, "hud-lap").text == "Tour 1/3")
    report["clickToGridSeconds"] = round(time.monotonic() - started, 3)
    report["backend"] = driver.find_element(By.ID, "race").get_attribute("data-backend")
    if not report["backend"]:
        raise RuntimeError("The live race did not report its renderer")
    if report["backend"] == "WebGL 2":
        report["renderer"] = driver.execute_script("""
          const gl=document.getElementById('screen').getContext('webgl2');
          const info=gl?.getExtension('WEBGL_debug_renderer_info');
          return gl?.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
        """)
    driver.find_element(By.ID, "pause").click()
    wait.until(lambda wd: wd.find_element(By.ID, "panel-title").text == "En pause")
    paused = driver.find_element(By.ID, "hud-time").text
    time.sleep(0.5)
    assert driver.find_element(By.ID, "hud-time").text == paused, "Clock advanced during pause"
    driver.find_element(By.CSS_SELECTOR, "#panel-actions button").click()
    driver.find_element(By.ID, "camera").click()
    wait.until(lambda wd: wd.find_element(By.ID, "minimap").is_displayed())
    driver.save_screenshot(str(OUTPUT / "cockpit.png"))
    driver.find_element(By.ID, "camera").click()
    laps = {"Tour 1/3"}
    driver.execute_script("""
      const intervals=[]; window.raceIntervals=intervals;
      let before;
      function frame(now) {
        if (document.getElementById('panel').open || document.hidden) return;
        if (before) intervals.push(now-before);
        before=now; requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    """)

    def complete(wd):
        # innerText includes the CSS uppercase transform on the dialog heading.
        # Wait for the open round podium, not the hidden dialog or the points list.
        lap, podium, error = wd.execute_script("""
          return [document.getElementById('hud-lap').textContent,
                  !!document.querySelector('#panel[open][data-kind="results"] .race-podium'),
                  document.getElementById('status').textContent];
        """)
        if error and wd.find_element(By.ID, "status").is_displayed():
            raise RuntimeError(error)
        laps.add(lap)
        return podium

    WebDriverWait(driver, 480, poll_frequency=1).until(complete)
    title = driver.find_element(By.ID, "panel-title")
    assert title.is_displayed() and title.get_property("textContent") == "Résultat de la manche"
    rows = [e.get_property("textContent") for e in driver.find_elements(
        By.CSS_SELECTOR, "#panel-body .race-podium li") if e.is_displayed()]
    assert laps == {"Tour 1/3", "Tour 2/3", "Tour 3/3"}, laps
    assert len(rows) == 4 and any(re.search(r"Lola Pop.*[0-9]+:[0-9]{2}\.[0-9]{2}", row) for row in rows), rows
    driver.save_screenshot(str(OUTPUT / "classement.png"))
    report.update(laps=sorted(laps), results=rows, clickToResultsSeconds=round(time.monotonic() - started, 3))


def main():
    OUTPUT.mkdir(parents=True, exist_ok=True)
    revision = os.environ["PUBLISHED_SHA"]
    if not re.fullmatch(r"[a-f0-9]{40}", revision):
        raise ValueError("PUBLISHED_SHA must be a full Git commit")
    driver = None
    report = {"url": SITE + "?demo=1", "expectedRevision": revision, "macOS": platform.mac_ver()[0], "pass": False}
    try:
        driver = webdriver.Safari(service=Service(executable_path="/usr/bin/safaridriver"))
        report["browser"] = driver.capabilities["browserName"]
        report["browserVersion"] = driver.capabilities["browserVersion"]
        report["servedRevision"] = read_public_revision(driver, report["url"], revision)
        qualify(driver, report)
        report["pass"] = True
    except Exception as error:
        report["error"] = str(error)
        if driver is not None:
            try:
                driver.save_screenshot(str(OUTPUT / "failure.png"))
                report["visibleText"] = driver.find_element(By.TAG_NAME, "body").text
            except Exception:
                pass
        raise
    finally:
        if driver is not None:
            try:
                report.update(driver.execute_script("""
                  const dt=(window.raceIntervals || []).slice().sort((a,b)=>a-b);
                  return {frames:dt.length,frameIntervalP95Ms:dt[Math.floor(dt.length*.95)]??null,
                    meanFps:dt.length ? dt.length*1000/dt.reduce((a,b)=>a+b,0) : null};
                """))
            except Exception:
                pass
        (OUTPUT / "course.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
        if driver is not None:
            driver.quit()


if __name__ == "__main__":
    main()
