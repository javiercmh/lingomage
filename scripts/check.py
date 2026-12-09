#!/usr/bin/env python3
"""Dependency-free test entry point. Run from any directory with Python 3.12+ and Node 22."""
import json
import posixpath
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def require_node():
    """Tests require() ES modules (Node 22.12+) and the factory harness uses module.registerHooks (Node 22.15+)."""
    version = subprocess.run(['node', '--version'], text=True, stdout=subprocess.PIPE).stdout.strip()
    major, minor = (int(part) for part in version.lstrip('v').split('.')[:2])
    assert (major, minor) >= (22, 15), 'Node 22.15 or newer is required (found ' + version + ')'
    # `node` comes from PATH, so the version varies by machine; print it so every run records what it tested.
    print('Node ' + version)


def main():
    require_node()
    assert not (ROOT / 'android/app/build.gradle.kts').exists() and not list((ROOT / 'android/app/src').rglob('*.kt')), 'Native implementation must not return to the subapp'
    # Ignored local IDE/build artifacts may remain after Git removes native source.
    observed = set()
    for path in sorted((ROOT / 'tests').iterdir()):
        if path.suffix not in {'.cjs', '.mjs'}:
            continue
        result = subprocess.run(['node', str(path)], cwd=ROOT, text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
        print(result.stdout, end='')
        if result.returncode:
            return result.returncode
        observed.update(re.findall(r'^SAFEGUARD ([A-Z]+-\d+)$', result.stdout, re.M))
    register = json.loads((ROOT / 'data/language-safeguards.json').read_text())
    ids = [rule['id'] for rule in register['requirements']]
    assert len(ids) == len(set(ids)), 'Duplicate safeguard IDs'
    for rule in register['requirements']:
        assert rule['status'] in {'active', 'retired'}
        if rule['status'] == 'active':
            assert rule['id'] in observed, 'Untested safeguard: ' + rule['id']
            assert (ROOT / rule['test']).is_file(), 'Missing test source'
    manifest = json.loads((ROOT / 'manifest.json').read_text())
    files = manifest['files']
    update = manifest['app2Update']
    assert manifest['main'] in files
    assert len(files) == len(set(files)), 'Duplicate manifest files'
    for name in files:
        assert (ROOT / name).is_file(), 'Missing packaged file: ' + name
    for name in update['managedFiles'] + update['seedFiles']:
        assert name in files, 'Owned file is not packaged: ' + name
    assert not set(update['managedFiles']) & set(update['seedFiles'])
    for name in files:
        if name.endswith(('.js', '.css', '.html')):
            assert name in update['managedFiles'], 'Code file would not ship in updates: ' + name
    for path in sorted((ROOT / 'js').rglob('*.js')):
        module = path.relative_to(ROOT).as_posix()
        assert module in files, 'Module is not in the manifest: ' + module
    for name in files:
        if name.startswith('js/') and name.endswith('.js'):
            for imported in re.findall(r"from\s+'(\.\.?/[^']+)'", (ROOT / name).read_text(encoding='utf-8')):
                target = posixpath.normpath(posixpath.join(posixpath.dirname(name), imported))
                assert target in files, name + ' imports a module outside the manifest: ' + imported
    for name in ['data/stories.json', 'data/settings.json', 'data/generation-checkpoints.json', 'data/usage.json', 'data/learning-signals.json']:
        assert name in update['seedFiles']
    assert update['seedDefaults']['data/generation-checkpoints.json'] == []
    # Release notes (PACKAGING.md#release-notes): one entry per published version, never removed.
    notes = update['whatsNew']
    assert manifest['version'] in notes, 'Add app2Update.whatsNew for version ' + manifest['version']
    for version, items in notes.items():
        assert re.fullmatch(r'\d+\.\d+\.\d+', version), 'Release-note key is not a version: ' + version
        assert isinstance(items, list) and items and all(isinstance(item, str) and item.strip() == item and item for item in items), 'Release notes for ' + version + ' must be non-empty strings'
        assert sum(len(item) for item in items) <= 500, 'Release notes for ' + version + ' are longer than 500 characters'
    assert list(notes) == sorted(notes, key=lambda v: tuple(map(int, v.split('.'))), reverse=True), 'List release notes newest first'
    assert update['seedDefaults']['data/usage.json'] == {'version': 1, 'days': {}}
    assert update['seedDefaults']['data/learning-signals.json'] == {'version': 1, 'languages': {}}
    assert json.loads((ROOT / 'data/learning-signals.json').read_text(encoding='utf-8')) == {'version': 1, 'languages': {}}, 'Learner lookup history must not be committed'
    for name in ['js/tracking/usage-stats.js', 'js/tracking/usage-tracker.js', 'js/tracking/consultation-signals.js', 'js/tracking/reading-exposure.js']:
        assert name in update['managedFiles']
    for name in ['js/generation/learning-validation.js', 'js/generation/generation-pipeline.js', 'data/language-safeguards.json']:
        assert name in update['managedFiles']
    print('PASS safeguard coverage and manifest ownership')
    return subprocess.call([sys.executable, '-m', 'unittest', 'discover', '-s', 'tests', '-p', 'test_*.py'], cwd=ROOT)


if __name__ == '__main__':
    raise SystemExit(main())
