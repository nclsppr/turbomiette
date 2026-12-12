"""Photograph both live race canvases with Safari on a previously qualified public build."""
import base64
import json
import os
import struct
import sys
import zlib
from pathlib import Path

OUTPUT = Path(".build/safari-public-race")


def kitchen_palette(rgb, width, height, view):
    """Check the two material landmarks in Lola's opening kitchen frames."""
    # A mostly grey frame can still have dozens of shades and colourful gate
    # decals. Look for warm wood spread over the scene, not just a few pixels.
    tiles = [0] * (12 * 8)
    pink = 0
    for y in range(64):
        row = ((2 * y + 1) * height // 128) * width
        for x in range(96):
            offset = 3 * (row + (2 * x + 1) * width // 192)
            r, g, b = rgb[offset:offset+3]
            if r >= 100 and r - g >= 10 and g - b >= 7 and r - b >= 40:
                tiles[(y // 8) * 12 + x // 8] += 1
            # The pink dash trim stays in this lower band even as the car turns.
            if 16 <= x < 80 and 42 <= y < 58 and r >= 130 and b >= 60 and r - g >= 50 and b - g >= 15:
                pink += 1
    warm = sum(count >= 16 for count in tiles)
    # Both grey Safari captures had zero warm tiles, with 0.2% pink in the
    # cockpit. Healthy Lola samples had at least 30 tiles and 19% pink.
    measures = {"warmTiles": warm, "palettePass": warm >= 8}
    if view == "cockpit":
        measures["dashPinkPercent"] = round(pink * 100 / (64 * 16), 2)
        measures["palettePass"] &= measures["dashPinkPercent"] >= 4
    return measures


def capture_race_canvas(driver, view):
    # SafariDriver desktop snapshots on hosted macOS can omit composited web layers.
    # Sample the live game's own drawing buffer immediately after its next animation
    # callback, before the browser compositor may discard the frame.
    result = driver.execute_async_script("""
      const view = arguments[0], done = arguments[arguments.length - 1];
      const source = document.getElementById('screen'), race = document.getElementById('race');
      const raf = window.requestAnimationFrame;
      const isGL = race.dataset.backend === 'WebGL 2';
      const gl = isGL ? source.getContext('webgl2') : null;
      const diagnostics = {attempts:0,colors:0,canvas:[],buffer:[],errors:[]};
      let finished = false, drawQueued = false;
      const wrapped = new Map();
      function settle(value) {
        if (finished) return;
        finished = true; clearTimeout(deadline);
        window.requestAnimationFrame = raf;
        if (gl) for (const [name, original] of wrapped) gl[name] = original;
        done(value);
      }
      function copy() {
        if (gl) {
          const w=gl.drawingBufferWidth, h=gl.drawingBufferHeight;
          diagnostics.buffer=[w,h];
          if (gl.isContextLost() || w<32 || h<32) return;
          const rgba=new Uint8Array(w*h*4);
          const fbo=gl.getParameter(gl.READ_FRAMEBUFFER_BINDING);
          const pack=gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING);
          try {
            gl.bindFramebuffer(gl.READ_FRAMEBUFFER,null);
            gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);
            gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
          } finally {
            gl.bindBuffer(gl.PIXEL_PACK_BUFFER,pack);
            gl.bindFramebuffer(gl.READ_FRAMEBUFFER,fbo);
          }
          return {rgba,w,h,invert:true,method:'WebGL 2 readPixels'};
        }
        // WebGPU diagnostic. Safari may make the compositor's surface available
        // only after a submitted frame. Retry through the following animation ticks.
        const w=source.width,h=source.height;
        if (w<32 || h<32) return;
        const photo=document.createElement('canvas'); photo.width=w; photo.height=h;
        const ctx=photo.getContext('2d',{willReadFrequently:true});
        ctx.drawImage(source,0,0);
        return {rgba:ctx.getImageData(0,0,w,h).data,w,h,invert:false,method:'canvas'};
      }
      function capture() {
        if (finished || race.dataset.camera!==view || document.getElementById('panel').open) return;
        diagnostics.canvas=[source.width,source.height]; diagnostics.attempts++;
        try {
          const capture=copy(); if(!capture) return;
          const {rgba,w,h,invert,method}=capture, swatches=new Set();
          for(let y=0;y<32;y++) for(let x=0;x<48;x++) {
            const i=4*(Math.floor((y+.5)*h/32)*w+Math.floor((x+.5)*w/48));
            if(rgba[i+3]>16) swatches.add((rgba[i]>>4)*256+(rgba[i+1]>>4)*16+(rgba[i+2]>>4));
          }
          diagnostics.colors=Math.max(diagnostics.colors,swatches.size);
          if(swatches.size<12) return;
          const width=Math.min(w,960), height=Math.max(1,Math.round(h*width/w));
          const rgb=new Uint8Array(width*height*3);
          for(let y=0;y<height;y++) {
            let sy=Math.floor(y*h/height); if(invert) sy=h-1-sy;
            for(let x=0;x<width;x++) {
              const i=4*(sy*w+Math.floor(x*w/width)), o=3*(y*width+x);
              rgb[o]=rgba[i];rgb[o+1]=rgba[i+1];rgb[o+2]=rgba[i+2];
            }
          }
          const chunks=[];
          for(let i=0;i<rgb.length;i+=8192) chunks.push(String.fromCharCode(...rgb.subarray(i,i+8192)));
          settle({colors:swatches.size,method,width,height,rgb:btoa(chunks.join(''))});
        } catch(e) {
          const msg=String(e); if(!diagnostics.errors.includes(msg)) diagnostics.errors.push(msg);
        }
      }
      const deadline=setTimeout(()=>settle({error:'Unverified '+view,diagnostics}),10000);
      // Also sample at the end of real graphics calls, before Safari can discard
      // its framebuffer at the compositor boundary. No draw or simulation is injected.
      if(gl) for(const name of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']) {
        const original=gl[name];wrapped.set(name,original);
        gl[name]=function(...args) {
          const result=original.apply(this,args);
          if(!drawQueued){drawQueued=true;queueMicrotask(()=>{drawQueued=false;capture();});}
          return result;
        };
      }
      window.requestAnimationFrame=function(callback) {
        return raf.call(window, function(t) {const result=callback(t); capture(); return result;});
      };
    """, view)
    if "rgb" not in result:
        raise RuntimeError(f"Unverified {view} race view: {result}")
    # Encode the captured RGB samples independently of Safari's 2D compositor.
    width, height = result["width"], result["height"]
    rgb = base64.b64decode(result.pop("rgb"), validate=True)
    assert len(rgb) == width * height * 3 and width <= 960
    stride = width * 3
    rows = b"".join(b"\0" + rgb[offset:offset+stride] for offset in range(0, len(rgb), stride))

    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))

    png = (b"\x89PNG\r\n\x1a\n"
           + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0))
           + chunk(b"IDAT", zlib.compress(rows)) + chunk(b"IEND", b""))
    (OUTPUT / f"{view}-frame.png").write_bytes(png)
    result.update(kitchen_palette(rgb, width, height, view))
    return result


def record_view(driver, view, report):
    frame = capture_race_canvas(driver, view)
    frames = report["frames"]
    frames[view] = frame
    if not frame["palettePass"]:
        detail = f'{frame["warmTiles"]}/96 zones chaudes'
        if view == "cockpit":
            detail += f', {frame["dashPinkPercent"]} % de rose sur le tableau de bord'
        print(f"::warning title=Palette Safari à vérifier::Cuisine de Lola ({view}) · {detail}. "
              f"Examiner {view}-frame.png.", flush=True)
    # Keep the first view's evidence if the next capture fails. A missing
    # second view cannot produce a successful palette check.
    if not all(frame["palettePass"] for frame in frames.values()):
        report["palettePass"] = False
    elif "overhead" in frames and "cockpit" in frames:
        report["palettePass"] = True


def main():
    from selenium import webdriver
    from selenium.webdriver.common.by import By
    from selenium.webdriver.safari.service import Service
    from selenium.webdriver.support.ui import WebDriverWait

    sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "web/scripts"))
    from safari_release import read_public_revision

    course = json.loads((OUTPUT / "course.json").read_text())
    sha = os.environ["PUBLISHED_SHA"]
    assert course["pass"] and course["servedRevision"] == sha, "Complete public race required"
    report = {"pass": False, "palettePass": None, "expectedRevision": sha, "url": course["url"], "frames": {}}
    driver = None
    try:
        driver = webdriver.Safari(service=Service(executable_path="/usr/bin/safaridriver"))
        report["servedRevision"] = read_public_revision(driver, course["url"], sha, attempts=1)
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
            record_view(driver, view, report)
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
