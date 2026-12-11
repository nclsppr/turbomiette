"""Verify the deployed game revision using the Safari session that will play it."""
import time
from urllib.parse import urljoin

from selenium.common.exceptions import WebDriverException


def read_public_revision(driver, game_url, expected, attempts=12):
    revision_url = urljoin(game_url, "revision.txt")
    for attempt in range(attempts):
        if attempt:
            time.sleep(3)
        try:
            driver.get(f"{revision_url}?expected={expected}&retry={attempt}")
            status, received = driver.execute_script("""
                return [performance.getEntriesByType('navigation')[0]?.responseStatus,
                        document.body?.innerText.trim().slice(0, 160) || ''];
            """)
            if received == expected:
                return received
            last = f"HTTP {status or 'unknown'}, body {received!r}"
        except WebDriverException as error:
            last = error.msg
    raise RuntimeError(f"Safari expected public revision {expected}, received {last}")
