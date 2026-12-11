#!/usr/bin/env python3
"""Exercise the archive checks with local fixtures. Never invoke signing tools."""
from contextlib import redirect_stdout
import io
from pathlib import Path
import plistlib
import runpy
import tempfile
import unittest
from unittest.mock import patch

release = runpy.run_path(str(Path(__file__).with_name('apple-release.py')))
team = 'ABCDEFGHIJ'
uuid = '12345678-9ABC-1234-ABCD-123456789012'
build = 123


def save(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(plistlib.dumps(data))


def fixture(folder, platform='tvos'):
    scheme, _, sdk, minimum = release['TARGETS'][platform]
    app = folder / 'Products/Applications' / (scheme + '.app')
    mac = platform == 'macos'
    base = app / 'Contents' if mac else app
    resources = base / 'Resources' if mac else base
    props = {'CFBundleIdentifier': release['BUNDLE'], 'CFBundleVersion': str(build),
             'CFBundleShortVersionString': release['version']()}
    save(folder / 'Info.plist', {'ApplicationProperties': {**props, 'ApplicationPath': 'Applications/' + app.name}})
    info = dict(props, CFBundleExecutable=scheme, DTPlatformName=sdk,
                ITSAppUsesNonExemptEncryption=False)
    if mac:
        info.update(CFBundleIconName=scheme, LSMinimumSystemVersion=minimum)
    else:
        info.update(CFBundleIcons={'CFBundlePrimaryIcon': {'CFBundleIconName': scheme}},
                    UIDeviceFamily=[1, 2], MinimumOSVersion=minimum)
    if platform == 'tvos':
        info.update(UIDeviceFamily=[3], GCSupportsControllerUserInteraction=True,
                    GCSupportsMultipleMicroGamepads=True,
                    GCSupportedGameControllers=[{'ProfileName': p} for p in release['TV_PROFILES']],
                    TVTopShelfImage={'TVTopShelfPrimaryImage': 'TopShelf', 'TVTopShelfPrimaryImageWide': 'TopShelfWide'})
    info['CFBundleLocalizations'] = ['fr', 'en']
    save(base / 'Info.plist', info)
    save(resources / 'PrivacyInfo.xcprivacy', release['check_sources']())
    (resources / 'Translations.json').write_bytes(release['TRANSLATIONS'].read_bytes())
    (resources / 'audio').mkdir()
    for audio in (release['ROOT'] / 'web/public/audio').glob('*.m4a'):
        (resources / 'audio' / audio.name).write_bytes(audio.read_bytes())
    for file in (resources / 'Assets.car', (base / 'MacOS' if mac else base) / scheme,
                 folder / 'dSYMs' / (app.name+'.dSYM/Contents/Resources/DWARF') / scheme):
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_bytes(b'fixture')
    return base


def mock_tools(args, **kwargs):
    if args[0] == 'codesign':
        return 'TeamIdentifier=' + team
    if args[1] == 'assetutil':
        return ''
    if args[1] == 'dwarfdump':
        return f'UUID: {uuid} (arm64)'
    raise AssertionError(args)


class AppleReleaseTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder = Path(folder.name)
        self.privacy = release['check_sources']()

    def check(self, platform='tvos', commands=mock_tools):
        with patch('subprocess.check_output', side_effect=commands), redirect_stdout(io.StringIO()):
            release['verify'](self.folder, platform, build, team, self.privacy)

    def test_signed_layouts(self):
        for platform in release['TARGETS']:
            with self.subTest(platform=platform):
                fixture(self.folder, platform)
                self.check(platform)

    def test_missing_translations(self):
        base = fixture(self.folder)
        (base / 'Translations.json').unlink()
        with self.assertRaisesRegex(ValueError, 'bilingual catalog'):
            self.check()

    def test_controller_config(self):
        base = fixture(self.folder)
        info = release['plist'](base / 'Info.plist')
        info['GCSupportedGameControllers'].pop()
        save(base / 'Info.plist', info)
        with self.assertRaisesRegex(ValueError, 'profiles'):
            self.check()

    def test_device_only(self):
        base = fixture(self.folder)
        info = release['plist'](base / 'Info.plist')
        info['DTPlatformName'] = 'appletvsimulator'
        save(base / 'Info.plist', info)
        with self.assertRaisesRegex(ValueError, 'SDK'):
            self.check()

    def test_privacy(self):
        base = fixture(self.folder)
        save(base / 'PrivacyInfo.xcprivacy', {'NSPrivacyTracking': True})
        with self.assertRaisesRegex(ValueError, 'Privacy'):
            self.check()

    def test_music(self):
        base = fixture(self.folder)
        (base / 'audio/breakfast-final.m4a').write_bytes(b'wrong')
        with self.assertRaisesRegex(ValueError, 'Audio'):
            self.check()

    def test_symbols(self):
        fixture(self.folder, 'ios')
        def mismatch(args, **kwargs):
            result = mock_tools(args)
            return result.replace(uuid, uuid[::-1]) if '.dSYM/' in str(args[-1]) else result
        with self.assertRaisesRegex(ValueError, 'dSYM'):
            self.check('ios', mismatch)

    def test_no_network_or_signing_in_plan(self):
        for platform in release['TARGETS']:
            with patch('sys.argv', ['release', 'plan', platform, '--build', '6']), \
                    patch('subprocess.run') as run, patch('subprocess.check_output') as output, \
                    redirect_stdout(io.StringIO()) as preview:
                release['main']()
                run.assert_not_called()
                output.assert_not_called()
                self.assertIn('CURRENT_PROJECT_VERSION=6 archive', preview.getvalue())
                self.assertNotIn('-allowProvisioningUpdates', preview.getvalue())


if __name__ == '__main__':
    unittest.main()
