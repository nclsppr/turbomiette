"""Photograph both live race canvases with Safari on a previously qualified Pages build."""
import base64
import json
import os
from pathlib import Path
from urllib.request import urlopen

from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.safari.service import Service
from selenium.webdriver.support.ui import WebDriverWait

OUTPUT = Path(".build/safari-public-race")


def capture_race_canvas(driver, view):
    # SafariDriver desktop snapshots on hosted macOS can omit composited web layers.
    # Sample the live game's own drawing buffer immediately after its next animation
    # callback, before the browser compositor may discard the frame.
    result = driver.execute_async_script("""
      const view = arguments[0], done = arguments[arguments.length - 1];
      const source = document.getElementById('screen'), race = document.getElementById('race');
      const raf = window.requestAnimationFrame;
      const image = document.createElement('canvas'), sample = document.createElement('canvas');
      const scale = Math.min(1, 960 / source.width);
      image.width = Math.max(1, Math.round(source.width * scale));
      image.height = Math.max(1, Math.round(source.height * scale));
      sample.width = 48; sample.height = 32;
      const photo = image.getContext('2d'), thumb = sample.getContext('2d', {willReadFrequently:true});
      let finished = false, tries = 0, highest = 0;
      function settle(value) {
        if (finished) return;
        finished = true; clearTimeout(deadline);
        window.requestAnimationFrame = raf; done(value);
      }
      function colors() {
        thumb.drawImage(image, 0, 0, sample.width, sample.height);
        const data = thumb.getImageData(0, 0, sample.width, sample.height).data;
        const swatches = new Set();
        for (let i=0; i<data.length; i+=4) if (data[i+3]>16)
          swatches.add((data[i]>>4)*256+(data[i+1]>>4)*16+(data[i+2]>>4));
        return swatches.size;
      }
      function readFramebuffer() {
        if (race.dataset.backend !== 'WebGL 2') return false;
        const gl = source.getContext('webgl2');
        if (!gl || gl.isContextLost()) return false;
        const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
        const bytes = new Uint8Array(w*h*4);
        const previous = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING);
        try {
          gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
          gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
        } finally { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, previous); }
        const raw=document.createElement('canvas');raw.width=w;raw.height=h;
        raw.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(bytes.buffer),w,h),0,0);
        photo.save(); photo.translate(0,image.height); photo.scale(1,-1);
        photo.drawImage(raw,0,0,image.width,image.height); photo.restore();
        return true;
      }
      function capture() {
        if (finished || race.dataset.camera!==view || document.getElementById('panel').open) return;
        try {
          let path='canvas';
          photo.drawImage(source,0,0,image.width,image.height);
          let count=colors();
          if (count<12 && ++tries % 3===0 && readFramebuffer()) {path='WebGL 2 readPixels';count=colors();}
          highest=Math.max(count,highest);
          if(count>=12) settle({colors:count, method:path, width:image.width,height:image.height,
                                png:image.toDataURL('image/png').split(',')[1]});
        } catch(e) {settle({error:String(e)});}
      }
      const deadline=setTimeout(()=>settle({error:'Uniform or unavailable '+view+' framebuffer',colors:highest}),8000);
      window.requestAnimationFrame=function(callback) {
        return raf.call(window, function(t) {const result=callback(t); capture(); return result;});
      };
    """, view)
    if "png" not in result:
        raise RuntimeError(f"Unverified {view} race view: {result}")
    png = base64.b64decode(result.pop("png"), validate=True)
    (OUTPUT / f"{view}-frame.png").write_bytes(png)
    return result


def main():
    course = json.loads((OUTPUT / "course.json").read_text())
    sha = os.environ["PUBLISHED_SHA"]
    assert course["pass"] and course["servedRevision"] == sha, "Complete public race required"
    with urlopen(f"https://nclsppr.github.io/turbomiette/revision.txt?frames={sha}", timeout=15) as check:
        assert check.read(64).decode().strip() == sha, "The public build changed since the race"
    report = {"pass": False, "servedRevision": sha, "url": course["url"], "frames": {}}
    driver = None
    try:
        driver = webdriver.Safari(service=Service(executable_path="/usr/bin/safaridriver"))
        driver.set_window_size(1024, 720)
        driver.get(course["url"])
        wait = WebDriverWait(driver, 90)
        wait.until(lambda wd: wd.find_element(By.ID, "go").text == "Prendre le départ")
        driver.find_element(By.CSS_SELECTOR, '#drivers [data-id="lola"]').click()
        driver.find_element(By.CSS_SELECTOR, '#tracks [data-id="breakfast"]').click()
        sound = driver.find_element(By.ID, "sound")
        if sound.is_selected():
            sound.click()
        driver.find_element(By.ID, "go").click()
        wait.until(lambda wd: wd.find_element(By.ID, "hud-lap").text == "Tour 1/3")
        race = driver.find_element(By.ID, "race")
        report["browserVersion"] = driver.capabilities["browserVersion"]
        report["backend"] = race.get_attribute("data-backend")
        assert report["backend"] == course["backend"] and report["browserVersion"] == course["browserVersion"]
        for view in ("overhead", "cockpit"):
            if race.get_attribute("data-camera") != view:
                driver.find_element(By.ID, "camera").click()
            wait.until(lambda wd: race.get_attribute("data-camera") == view)
            report["frames"][view] = capture_race_canvas(driver, view)
        report["pass"] = True
    except Exception as error:
        report["error"] = str(error)
        raise
    finally:
        (OUTPUT / "rendered-views.json").write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n")
        if driver is not None:
            driver.quit()


if __name__ == "__main__":
    main()
