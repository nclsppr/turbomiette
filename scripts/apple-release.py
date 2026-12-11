#!/usr/bin/env python3
"""Check or prepare local Xcode archives. No upload, provisioning update or export."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import plistlib
import re
import shlex
import struct
import subprocess
import sys
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
PROJECT = ROOT / 'TurboMiette.xcodeproj'
BUNDLE = 'fr.pieper.turbomiette'
TRANSLATIONS = ROOT / 'Sources/TurboMiette/Translations.json'
TV_PROFILES = ['ExtendedGamepad', 'DirectionalGamepad', 'MicroGamepad']
TRACKS = ['breakfast', 'unicorn-bedroom', 'garage-workshop',
          'sandbox-square', 'forest-picnic', 'christmas-garden']
# scheme, destination, device SDK, minimum OS
TARGETS = {
    'ios': ('TurboMiette', 'iOS', 'iphoneos', '18.0'),
    'macos': ('TurboMiette', 'macOS', 'macosx', '15.0'),
    'tvos': ('TurboMietteTV', 'tvOS', 'appletvos', '26.0'),
}


def require(ok, message):
    if not ok:
        raise ValueError(message)


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def plist(path):
    with path.open('rb') as handle:
        return plistlib.load(handle)


def check_tv(info):
    require(info.get('GCSupportsControllerUserInteraction') is True and
            info.get('GCSupportsMultipleMicroGamepads') is True and
            info.get('GCRequiresControllerUserInteraction', False) is False,
            'tvOS requires controller interaction support, including the Siri Remote')
    profiles = [entry['ProfileName'] for entry in info['GCSupportedGameControllers']]
    require(profiles == TV_PROFILES, f'Unexpected game controller profiles {profiles}')


def check_brand():
    resources = ROOT / 'Resources'
    manifest = json.loads((resources / 'TV-brand-sha256.json').read_text())
    files = {path.relative_to(resources).as_posix() for path in
             (resources / 'TV.xcassets').rglob('*') if path.is_file() and not path.name.startswith('.')}
    require(files == set(manifest['outputs']), 'Unexpected or missing catalog files')
    for name, sha in {**manifest['sources'], **manifest['outputs']}.items():
        require(digest(resources / name) == sha, f'Regenerate tvOS catalog for {name}')
    brand = resources / 'TV.xcassets/TurboMietteTV.brandassets'

    def entries(folder, key):
        return json.loads((folder / 'Contents.json').read_text())[key]

    def images(folder, width, height, scales, opaque):
        records = entries(folder, 'images')
        require([i['scale'] for i in records] == scales, f'Invalid scale in {folder}')
        for image in records:
            with (folder / image['filename']).open('rb') as handle:
                header = handle.read(26)
            scale = int(image['scale'][0])
            require(image['idiom'] == 'tv' and header[:8] == b'\x89PNG\r\n\x1a\n' and
                    struct.unpack('>II', header[16:24]) == (width*scale, height*scale) and
                    header[24] == 8 and header[25] == (2 if opaque else 6),
                    f'Wrong platform, dimensions or alpha for {image["filename"]}')

    assets = entries(brand, 'assets')
    require(len(assets) == 4 and {(a['role'], a['size']) for a in assets} == {
        ('primary-app-icon', '1280x768'), ('primary-app-icon', '400x240'),
        ('top-shelf-image', '1920x720'), ('top-shelf-image-wide', '2320x720')},
        'Missing tvOS icon or Top Shelf')
    for asset in assets:
        require(asset['idiom'] == 'tv', 'Unexpected platform in brand assets')
        folder = brand / asset['filename']
        w, h = map(int, asset['size'].split('x'))
        if asset['role'] == 'primary-app-icon':
            layers = entries(folder, 'layers')
            require(len(layers) == 3, 'Expected icon with three layers')
            for index, layer in enumerate(layers):
                images(folder / layer['filename'] / 'Content.imageset', w, h,
                       ['1x'] if w == 1280 else ['1x', '2x'], index == 2)
        else:
            images(folder, w, h, ['1x', '2x'], True)


def check_sources():
    check_brand()
    check_tv(plist(ROOT / 'Resources/Info-tvOS.plist'))
    translations = json.loads(TRANSLATIONS.read_text())
    require(translations.get('exact') and translations.get('phrases'), 'Translation catalog missing')
    pbx = (PROJECT / 'project.pbxproj').read_text()
    require(pbx.count('ASSETCATALOG_COMPILER_APPICON_NAME = TurboMietteTV;') == 2 and
            'TV.xcassets in Resources' in pbx, 'Missing tvOS brand catalog in project')
    for scheme in set(t[0] for t in TARGETS.values()):
        xml = ET.parse(PROJECT / 'xcshareddata/xcschemes' / (scheme + '.xcscheme'))
        require(xml.find('ArchiveAction').get('buildConfiguration') == 'Release' and
                xml.find(f".//BuildActionEntry[@buildForArchiving='YES']/BuildableReference[@BlueprintName='{scheme}']") is not None,
                f'Archive target missing from {scheme}')
    privacy = plist(ROOT / 'Sources/TurboMiette/PrivacyInfo.xcprivacy')
    require(privacy['NSPrivacyTracking'] is False and not privacy.get('NSPrivacyTrackingDomains'),
            'Review tracking disclosures')
    data = privacy['NSPrivacyCollectedDataTypes']
    require({item['NSPrivacyCollectedDataType'] for item in data} ==
            {'NSPrivacyCollectedDataTypeUserID', 'NSPrivacyCollectedDataTypeGameplayContent'}
            and all(item['NSPrivacyCollectedDataTypeLinked'] is True and
                    item['NSPrivacyCollectedDataTypeTracking'] is False and
                    item['NSPrivacyCollectedDataTypePurposes'] == ['NSPrivacyCollectedDataTypePurposeAppFunctionality']
                    for item in data), 'Review App Store data use')
    require(privacy['NSPrivacyAccessedAPITypes'] == [{
        'NSPrivacyAccessedAPIType': 'NSPrivacyAccessedAPICategoryUserDefaults',
        'NSPrivacyAccessedAPITypeReasons': ['CA92.1']}], 'Review required-reason APIs')
    for track in TRACKS:
        for ending in ('.m4a', '-final.m4a'):
            require((ROOT / 'web/public/audio' / (track + ending)).stat().st_size > 0, 'Missing music')
    return privacy


def version():
    versions = set(re.findall(r'MARKETING_VERSION = ([0-9.]+);', (PROJECT / 'project.pbxproj').read_text()))
    require(len(versions) == 1, 'Expected a single product version')
    return versions.pop()


def check_contents(archive, platform, build, privacy):
    scheme, _, sdk, minimum = TARGETS[platform]
    app = archive / 'Products/Applications' / (scheme + '.app')
    props = plist(archive / 'Info.plist')['ApplicationProperties']
    base = app / 'Contents' if platform == 'macos' else app
    resources = base / 'Resources' if platform == 'macos' else base
    info = plist(base / 'Info.plist')
    expected = {'CFBundleIdentifier': BUNDLE, 'CFBundleVersion': str(build),
                'CFBundleShortVersionString': version()}
    for key, value in expected.items():
        require(info[key] == props[key] == value, f'Archive metadata mismatch for {key}')
    require(props['ApplicationPath'] == 'Applications/' + app.name and
            info['CFBundleExecutable'] == scheme and info['DTPlatformName'] == sdk and
            info['ITSAppUsesNonExemptEncryption'] is False, 'Wrong product, SDK or encryption declaration')
    os_key = 'LSMinimumSystemVersion' if platform == 'macos' else 'MinimumOSVersion'
    require(info[os_key] == minimum, f'Unexpected minimum {platform} version')
    if platform == 'tvos':
        check_tv(info)
        require(info['UIDeviceFamily'] == [3] and info['CFBundleIcons']['CFBundlePrimaryIcon']
                and info['TVTopShelfImage']['TVTopShelfPrimaryImage']
                and info['TVTopShelfImage']['TVTopShelfPrimaryImageWide'], 'Missing compiled tvOS artwork')
    elif platform == 'ios':
        require(set(info['UIDeviceFamily']) == {1, 2} and info['CFBundleIcons']['CFBundlePrimaryIcon'],
                'Missing iPhone or iPad support')
    else:
        require(info.get('CFBundleIconName') or info.get('CFBundleIconFile'), 'Missing Mac icon')
    require(plist(resources / 'PrivacyInfo.xcprivacy') == privacy, 'Privacy manifest changed')
    require({'fr', 'en'}.issubset(info.get('CFBundleLocalizations', [])) and
            (resources / 'Translations.json').is_file() and
            digest(resources / 'Translations.json') == digest(TRANSLATIONS),
            'Missing or stale bilingual catalog')
    for source in (ROOT / 'web/public/audio').glob('*.m4a'):
        require(digest(source) == digest(resources / 'audio' / source.name), 'Audio mismatch '+source.name)
    executable = base / 'MacOS' / scheme if platform == 'macos' else base / scheme
    symbols = archive / 'dSYMs' / (app.name + '.dSYM/Contents/Resources/DWARF') / scheme
    assets = resources / 'Assets.car'
    for file in (executable, symbols, assets):
        require(file.stat().st_size > 0, f'Empty file {file}')
    return app, executable, symbols, assets


def command(*args):
    return subprocess.check_output(args, text=True, stderr=subprocess.STDOUT)


def verify(archive, platform, build, team, privacy):
    app, executable, symbols, assets = check_contents(archive, platform, build, privacy)
    command('codesign', '--verify', '--deep', '--strict', app)
    details = command('codesign', '--display', '--verbose=4', app)
    require(f'TeamIdentifier={team}' in details.splitlines(), 'Unexpected signing team')
    command('xcrun', 'assetutil', '--validate-file', assets)

    def uuids(file):
        output = command('xcrun', 'dwarfdump', '--uuid', file)
        return set(re.findall(r'UUID: ([0-9A-Fa-f-]{36}) [(]([^)]+)[)]', output))

    binary_ids = uuids(executable)
    require(binary_ids and binary_ids == uuids(symbols), 'dSYM mismatch')
    require('arm64' in {a for _, a in binary_ids}, 'Missing arm64 executable')
    print(json.dumps({'product': app.name, 'version': version(), 'build': build,
                      'platform': platform, 'uuids': sorted(binary_ids),
                      'binarySHA256': digest(executable), 'assetsSHA256': digest(assets),
                      'localSignatureAndContents': 'verified'}, indent=2))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest='action', required=True)
    sub.add_parser('check', help='Verify committed resources and privacy metadata, no Apple SDK needed')
    for action in ('plan', 'archive', 'verify'):
        p = sub.add_parser(action)
        p.add_argument('platform', choices=TARGETS)
        p.add_argument('--build', type=int, required=True, help='Build number for this candidate')
        if action == 'verify':
            p.add_argument('path', type=Path)
    args = parser.parse_args()
    privacy = check_sources()
    if args.action == 'check':
        print('Apple source checks passed. No signing or distribution performed.')
        return
    require(args.build > 0, 'Choose a positive build number')
    scheme, os_name, _, _ = TARGETS[args.platform]
    team = os.environ.get('TURBOMIETTE_TEAM')
    output = ROOT / '.build/testflight' / f'{scheme}-{args.platform}-{version()}-{args.build}.xcarchive'
    cmd = ['xcodebuild', '-project', PROJECT.name, '-scheme', scheme,
           '-configuration', 'Release', '-destination', 'generic/platform=' + os_name,
           '-archivePath', str(output.relative_to(ROOT)), 'CODE_SIGN_STYLE=Automatic',
           'CODE_SIGNING_ALLOWED=YES', 'CODE_SIGNING_REQUIRED=YES', 'ONLY_ACTIVE_ARCH=NO',
           'CURRENT_PROJECT_VERSION=' + str(args.build), 'archive']
    if args.action == 'plan':
        print(shlex.join(cmd))
        return
    require(sys.platform == 'darwin' and team and re.fullmatch('[A-Z0-9]{10}', team),
            'Use macOS with Xcode and set TURBOMIETTE_TEAM to your developer team ID')
    if args.action == 'archive':
        require(not output.exists(), f'Archive already exists: {output}')
        output.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(cmd, check=True, cwd=ROOT)
    else:
        output = args.path.resolve()
    verify(output, args.platform, args.build, team, privacy)


if __name__ == '__main__':
    try:
        main()
    except (ValueError, KeyError, TypeError, OSError, plistlib.InvalidFileException, ET.ParseError,
            subprocess.CalledProcessError) as error:
        if isinstance(error, subprocess.CalledProcessError) and error.output:
            print(error.output, file=sys.stderr)
        sys.exit(f'Apple validation failed: {error}')
