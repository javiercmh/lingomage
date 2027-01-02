import json
import os
import stat
import sys
import tempfile
import threading
import time
import unittest
from unittest.mock import patch
import urllib.error
import urllib.request
from pathlib import Path

from dev_server import DevServer, Handler, atomic_write


FAKE_CODEX = r'''import json, os, sys, time
mode = os.path.basename(sys.argv[0])
required = ['features.shell_tool=false', 'features.web_search_request=false', 'features.apply_patch_freeform=false', 'mcp_servers={}']
if any(value not in sys.argv for value in required): sys.exit(3)
threads = 0  # Like Codex, every thread gets its own id: with a shared one, parallel requests lose each other's answers.
for line in sys.stdin:
    message = json.loads(line)
    method = message.get('method')
    params = message.get('params') or {}
    ident = message.get('id')
    if method == 'initialized':
        continue
    if method == 'initialize': result = {}
    elif method == 'account/read': result = {'account': None if 'noaccount' in mode else {'type': 'chatgpt'}}
    elif method == 'model/list':
        result = {'data': [{'id': 'fake-model', 'displayName': 'Fake model', 'supportedReasoningEfforts': [{'reasoningEffort': 'low'}, {'reasoningEffort': 'high'}]}], 'nextCursor': None}
    elif method == 'thread/start':
        if params.get('ephemeral') is not True or params.get('runtimeWorkspaceRoots') != [] or params.get('baseInstructions') != '' or params.get('cwd','').startswith('/home/'):
            sys.stdout.write(json.dumps({'jsonrpc':'2.0','id':ident,'error':{'code':-1,'message':'thread was not isolated'}})+'\n'); sys.stdout.flush(); continue
        threads += 1
        result = {'thread': {'id': f'thread-{threads}'}, 'instructionSources': []}
    elif method == 'turn/start':
        thread = params.get('threadId')
        sys.stdout.write(json.dumps({'jsonrpc': '2.0', 'id': ident, 'result': {'turn': {'id': 'turn-1', 'status': 'inProgress'}}}) + '\n'); sys.stdout.flush()
        value = (params.get('input') or [{}])[0].get('text', '')
        if 'retry-request' in value or 'broken-request' in value:
            problem = {'threadId': thread, 'willRetry': 'retry-request' in value, 'error': {'message': 'fake stream problem'}}
            sys.stdout.write(json.dumps({'jsonrpc': '2.0', 'method': 'error', 'params': problem}) + '\n'); sys.stdout.flush()
        time.sleep(1.3 if 'slow-request' in value else 0.2)
        status = 'failed' if 'fail-request' in value else 'completed'
        turn = {'id': 'turn-1', 'status': status, 'items': [{'type': 'agentMessage', 'text': 'fake response'}]}
        if status == 'failed': turn['error'] = {'message': 'fake provider failure'}
        sys.stdout.write(json.dumps({'jsonrpc': '2.0', 'method': 'turn/completed', 'params': {'threadId': thread, 'turn': turn}}) + '\n'); sys.stdout.flush()
        continue
    elif method == 'turn/interrupt':
        result = {}
        sys.stdout.write(json.dumps({'jsonrpc': '2.0', 'method': 'turn/completed', 'params': {'threadId': params.get('threadId'), 'turn': {'id': params.get('turnId'), 'status': 'interrupted'}}}) + '\n'); sys.stdout.flush()
    else: result = {}
    if ident is not None:
        sys.stdout.write(json.dumps({'jsonrpc': '2.0', 'id': ident, 'result': result}) + '\n'); sys.stdout.flush()
'''


class DevelopmentServerTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix='lingomage-test-')
        self.root = Path(self.temp.name)
        # A stand-in sign-in, so the tests neither need nor touch the developer's real one (CI has none).
        codex_home = self.root / 'codex-home'
        codex_home.mkdir()
        (codex_home / 'auth.json').write_text('{}', encoding='utf-8')
        environment = patch.dict(os.environ, {'CODEX_HOME': str(codex_home)})
        environment.start()
        self.addCleanup(environment.stop)
        self.mock_server = DevServer(('127.0.0.1', 0), self.root, 'mock')
        self.mock_thread = threading.Thread(target=self.mock_server.serve_forever, daemon=True)
        self.mock_thread.start()
        self.live_server = None

    def tearDown(self):
        for server in (self.live_server, self.mock_server):
            if server:
                server.shutdown()
                server.server_close()
        self.temp.cleanup()

    def fake_executable(self, name='fakecodex'):
        path = self.root / name
        path.write_text(f'#!{sys.executable}\n' + FAKE_CODEX, encoding='utf-8')
        path.chmod(path.stat().st_mode | stat.S_IXUSR)
        return str(path)

    def start_live(self, codex=None):
        server = DevServer(('127.0.0.1', 0), self.root, 'chatgpt', codex or self.fake_executable())
        try:
            server.start_chatgpt()
        except BaseException:
            server.server_close()
            raise
        threading.Thread(target=server.serve_forever, daemon=True).start()
        # Only a serving server goes to tearDown: shutdown() blocks forever on one that never served.
        self.live_server = server
        return server

    def post(self, server, path, value, headers=None):
        request = urllib.request.Request(
            f'http://127.0.0.1:{server.server_port}{path}',
            data=json.dumps(value).encode(), headers={'Content-Type': 'application/json', **(headers or {})},
        )
        try:
            with urllib.request.urlopen(request, timeout=20) as response:
                return response.status, json.load(response)
        except urllib.error.HTTPError as error:
            try:
                return error.code, json.loads(error.read())
            finally:
                error.close()

    def ai(self, server, action, **kwargs):
        return self.post(server, '/__bridge/ai', {'action': action, **kwargs})

    def start_request(self, server, text='hello'):
        return self.ai(server, 'start', data={
            'providerId': 'chatgpt', 'model': 'fake-model', 'instructions': 'Be concise.', 'input': text,
        })

    def wait_until(self, check, what, seconds=20):
        # The limit only ends a hung test; a passing one returns as soon as the event happens, also on a busy computer.
        deadline = time.monotonic() + seconds
        while time.monotonic() < deadline:
            value = check()
            if value:
                return value
            time.sleep(0.05)
        self.fail(f'Timed out waiting for {what}.')

    def wait_for_result(self, server, request_id):
        def finished():
            status, value = self.ai(server, 'result', requestId=request_id)
            return (status, value) if status != 200 or value is not None else None
        return self.wait_until(finished, 'the result')

    def wait_for_turn(self, server, request_id):
        self.wait_until(lambda: server.requests[request_id].get('turnId'), 'the turn to start')

    def test_atomic_workspace_write_preserves_original_on_failure(self):
        path = self.root / 'data' / 'stories.json'
        atomic_write(path, b'original')
        with patch('dev_server.os.replace', side_effect=OSError('simulated replacement failure')):
            with self.assertRaises(OSError):
                atomic_write(path, b'replacement')
        self.assertEqual(path.read_bytes(), b'original')
        self.assertEqual(list(path.parent.iterdir()), [path])
        atomic_write(path, '日本語'.encode('utf-8'))
        self.assertEqual(path.read_text('utf-8'), '日本語')

    def test_learner_files_live_outside_committed_seeds(self):
        root = self.root / 'workspace'
        (root / 'data').mkdir(parents=True)
        (root / 'manifest.json').write_text(json.dumps({'app2Update': {
            'seedFiles': ['data/stories.json', 'data/usage.json'],
            'seedDefaults': {'data/stories.json': [], 'data/usage.json': {'version': 1, 'days': {}}}}}), encoding='utf-8')
        (root / 'data' / 'stories.json').write_text('[]\n', encoding='utf-8')
        (root / 'data' / 'fixture.json').write_text('{"fixed": true}', encoding='utf-8')
        server = DevServer(('127.0.0.1', 0), root, 'mock')
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            base = f'http://127.0.0.1:{server.server_port}/__bridge'
            read = lambda name: urllib.request.urlopen(f'{base}/readFile?name={name}', timeout=20).read().decode()
            self.assertEqual(json.loads(read('data/usage.json')), {'version': 1, 'days': {}}, 'seeded from seedDefaults')
            request = urllib.request.Request(f'{base}/writeFile?name=data/stories.json', data=b'[{"id":"s1"}]')
            self.assertTrue(json.load(urllib.request.urlopen(request, timeout=20)))
            self.assertEqual(read('data/stories.json'), '[{"id":"s1"}]')
            self.assertEqual((root / 'data' / 'stories.json').read_text('utf-8'), '[]\n', 'committed seed untouched')
            self.assertEqual((root / '.dev-data' / 'data' / 'stories.json').read_text('utf-8'), '[{"id":"s1"}]')
            self.assertEqual(read('data/fixture.json'), '{"fixed": true}', 'app files are still read from the workspace')
            request = urllib.request.Request(f'{base}/saveState?key=k', data=b'v')
            urllib.request.urlopen(request, timeout=20).close()
            self.assertFalse((root / 'data' / 'dev-preferences.json').exists())
            names = [entry['name'] for entry in json.load(urllib.request.urlopen(f'{base}/listFiles', timeout=20))]
            self.assertIn('data/stories.json', names)
            self.assertFalse(any(name.startswith('.dev-data') for name in names))
        finally:
            server.shutdown()
            server.server_close()
        restarted = DevServer(('127.0.0.1', 0), root, 'mock')
        restarted.server_close()
        self.assertEqual((root / '.dev-data' / 'data' / 'stories.json').read_text('utf-8'), '[{"id":"s1"}]', 'restart keeps local data')

    def test_mock_mode_and_origin_guard(self):
        status, result = self.ai(self.mock_server, 'providers')
        self.assertEqual(status, 200)
        self.assertTrue(result['providers'][0]['connected'])
        status, _ = self.post(self.mock_server, '/__bridge/ai', {'action': 'providers'}, headers={'Origin': 'http://evil.example'})
        self.assertEqual(status, 403)

    def test_mock_has_no_sessions_and_answers_exactly_like_an_old_host(self):
        status, body = self.ai(self.mock_server, 'capabilities')
        self.assertEqual((status, body['error']['code'], body['error']['message']),
                         (400, 'invalid_request', 'Unsupported AI command.'))
        self.assertEqual(self.mock_server.requests, {})

    def test_mock_background_service_failure_is_terminal_and_acknowledgeable(self):
        data = {'providerId': 'chatgpt', 'model': 'development-mock', 'instructions': '', 'input': '{}'}
        status, request_id = self.ai(self.mock_server, 'start', data=data)
        self.assertEqual(status, 200)
        self.mock_server.requests[request_id]['error'] = {'code': 'background_service', 'message': 'Android could not keep background work running.'}
        status, result = self.ai(self.mock_server, 'result', requestId=request_id)
        self.assertEqual((status, result['error']['code']), (400, 'background_service'))
        self.assertEqual(self.ai(self.mock_server, 'acknowledge', requestId=request_id)[1], True)

    def test_mock_summary_checkpoint_and_release(self):
        status, request_id = self.ai(self.mock_server, 'start', data={
            'providerId': 'chatgpt', 'model': 'development-mock',
            'instructions': 'Summarize.', 'input': json.dumps({
                'kind': 'summary', 'previousMemory': {}, 'chapterChunk': 'Mia finds a key.',
            }),
        })
        self.assertEqual(status, 200)
        self.mock_server.requests[request_id]['ready'] = 0
        status, raw = self.ai(self.mock_server, 'result', requestId=request_id)
        self.assertEqual(status, 200)
        result = json.loads(raw)
        self.assertEqual(result['newEvents'][0]['event'], 'Mia finds a key.')
        self.assertEqual(result['situation'], ['Mia finds a key.'])
        self.assertEqual(self.ai(self.mock_server, 'acknowledge', requestId=request_id)[0], 200)
        self.assertFalse(self.mock_server.requests)

    def test_mock_memory_compaction(self):
        status, request_id = self.ai(self.mock_server, 'start', data={
            'providerId': 'chatgpt', 'model': 'development-mock', 'instructions': 'Condense.',
            'input': json.dumps({'kind': 'memory-compact', 'previousArcs': [{'id': 'A1', 'text': 'Mia arrives.', 'covers': ['E1']}],
                                 'events': [{'id': 'E2', 'event': 'Mia finds a key.'}, {'id': 'E3', 'event': 'Mia opens a door.'}]}),
        })
        self.assertEqual(status, 200)
        self.mock_server.requests[request_id]['ready'] = 0
        status, raw = self.ai(self.mock_server, 'result', requestId=request_id)
        self.assertEqual(json.loads(raw), {'arcs': [{'text': 'Mia arrives.', 'covers': ['E1']}, {'text': 'Mia finds a key. Mia opens a door.', 'covers': ['E2', 'E3']}]})
        self.assertEqual(self.ai(self.mock_server, 'acknowledge', requestId=request_id)[0], 200)

    def test_mock_language_plan_and_story(self):
        for language in ('de', 'ja', 'ru', 'es-CL', 'es-419', 'fr'):
            status, request_id = self.ai(self.mock_server, 'start', data={
                'providerId': 'chatgpt', 'model': 'development-mock',
                'input': json.dumps({'kind': 'language-plan', 'languageCode': language}),
            })
            self.assertEqual(status, 200)
            self.mock_server.requests[request_id]['ready'] = 0
            plan = json.loads(self.ai(self.mock_server, 'result', requestId=request_id)[1])
            self.assertLessEqual(len(plan['vocabulary']), 5)
            self.assertLessEqual(len(plan['grammar']), 2)
            self.assertGreater(len(plan['vocabulary']), 1, 'the warm-up needs several cards')
            readings = [item.get('reading') for item in plan['vocabulary']]
            self.assertEqual(any(readings), language in ('ja', 'ru'))
            self.ai(self.mock_server, 'acknowledge', requestId=request_id)
            self.assertNotIn('storySegments', json.loads(Handler.mock_story(json.dumps({'languageCode': language}))))

    def test_mock_draft_and_language_edit(self):
        def ask(text):
            status, request_id = self.ai(self.mock_server, 'start', data={'providerId': 'chatgpt', 'model': 'development-mock', 'input': text})
            self.assertEqual(status, 200)
            self.mock_server.requests[request_id]['ready'] = 0
            reply = json.loads(self.ai(self.mock_server, 'result', requestId=request_id)[1])
            self.ai(self.mock_server, 'acknowledge', requestId=request_id)
            return reply
        # A first draft is asked for in plain words; the mock still answers in the story's language.
        story = ask('Write a story for a learner of Japanese at JLPT level N5.')
        self.assertEqual(story['title'], '小さな一日')
        # Spanish follows the region the draft names: Chile has its own sample, the others share a neutral one.
        for locale, word, other in (('es-CL', 'palta', 'mercado'), ('es-419', 'mercado', 'palta'), ('es-MX', 'mercado', 'palta')):
            story = ask(f'Write a story for a learner of Spanish at CEFR level A1.\nWrite for the locale {locale}. Keep it natural.')['story']
            self.assertIn(word, story)
            self.assertNotIn(other, story)
            notes = json.loads(Handler.mock_notes({'languageCode': locale, 'chapter': {'story': story}}))['glossary']
            self.assertGreaterEqual(len(notes), 20)
        edited = ask(json.dumps({'kind': 'language-edit', 'title': 'Titel', 'story': 'Text.'}))
        self.assertEqual(edited, {'title': 'Titel', 'story': 'Text.'})

    def test_live_account_and_model_discovery(self):
        server = self.start_live()
        status, providers = self.ai(server, 'providers')
        self.assertTrue(providers['providers'][0]['connected'])
        status, models = self.ai(server, 'models', providerId='chatgpt')
        self.assertEqual(models['models'], [{'id': 'fake-model', 'name': 'Fake model', 'reasoningLevels': ['low', 'high']}])

    def test_disconnected_account_is_actionable(self):
        with self.assertRaisesRegex(RuntimeError, 'codex login'):
            server = DevServer(('127.0.0.1', 0), self.root, 'chatgpt', self.fake_executable('fakecodex-noaccount'))
            try:
                server.start_chatgpt()
            finally:
                server.server_close()

    def test_missing_codex_is_actionable(self):
        server = DevServer(('127.0.0.1', 0), self.root, 'chatgpt', str(self.root / 'missing-codex'))
        try:
            with self.assertRaisesRegex(RuntimeError, 'Install Codex'):
                server.start_chatgpt()
        finally:
            server.server_close()

    def test_delayed_completion_retention_and_acknowledgement(self):
        server = self.start_live()
        status, request_id = self.start_request(server)
        self.assertEqual(status, 200)
        second_status, second_id = self.start_request(server, 'second')
        self.assertEqual(second_status, 200)
        for ident in (request_id, second_id):
            self.assertEqual(self.wait_for_result(server, ident), (200, 'fake response'))
        self.assertEqual(self.ai(server, 'acknowledge', requestId=request_id)[1], True)
        self.assertEqual(self.ai(server, 'result', requestId=request_id)[0], 400)

    def test_provider_failure_is_terminal_and_acknowledgeable(self):
        server = self.start_live()
        _, request_id = self.start_request(server, 'fail-request')
        status, result = self.wait_for_result(server, request_id)
        self.assertEqual(status, 400)
        self.assertIn('fake provider failure', result['error']['message'])
        self.assertEqual(self.ai(server, 'acknowledge', requestId=request_id)[1], True)

    def test_stream_error_waits_while_codex_retries(self):
        server = self.start_live()
        for text, expected in (('retry-request', (200, 'fake response')), ('broken-request', (400, 'fake stream problem'))):
            _, request_id = self.start_request(server, text)
            status, result = self.wait_for_result(server, request_id)
            self.assertEqual((status, result if status == 200 else result['error']['message']), expected)
            self.ai(server, 'acknowledge', requestId=request_id)

    def test_cancel_and_subprocess_shutdown(self):
        server = self.start_live()
        _, request_id = self.start_request(server, 'slow-request')
        self.wait_for_turn(server, request_id)
        self.assertEqual(self.ai(server, 'cancel', requestId=request_id)[1], True)
        self.assertEqual(self.ai(server, 'result', requestId=request_id)[0], 400)

        server2 = DevServer(('127.0.0.1', 0), self.root, 'chatgpt', self.fake_executable())
        server2.start_chatgpt()
        server2.server_close()
        self.assertTrue(server2.app_server.process.poll() is not None)

    def test_subprocess_failure_becomes_terminal_error(self):
        server = self.start_live()
        _, request_id = self.start_request(server, 'slow-request')
        self.wait_for_turn(server, request_id)
        server.app_server.process.kill()
        server.app_server.process.wait(timeout=20)
        status, result = self.wait_for_result(server, request_id)
        self.assertEqual(status, 400)
        self.assertIn('stopped unexpectedly', result['error']['message'])


class MockStoryTests(unittest.TestCase):
    def test_matching_glossary_in_every_story_request(self):
        for language in ('de', 'ja', 'ru', 'es-CL', 'es-419', 'fr'):
            for kind in ('story', 'continue', 'rewrite'):
                with self.subTest(language=language, kind=kind):
                    result = json.loads(Handler.mock_story(json.dumps({
                        'languageCode': language, 'kind': kind, 'practice': 'Hiking vocabulary',
                    })))
                    self.assertTrue(result['glossary'])
                    for note in result['glossary']:
                        self.assertTrue(all(form in result['story'] for form in note['forms']))
                    self.assertNotIn('storySegments', result)  # The app requests readings separately.


    def test_notes_for_a_numbered_chapter_with_a_region_tag(self):
        # What the app sends: every word numbered, and tags such as de-DE (Japanese words can be split by numbers).
        for language, story in (('de-DE', '[1]Am [2]Morgen [3]gehen'), ('ja-JP', '[1]町[2]へ[3]行き[4]ます'),
                                ('ru-RU', '[1]Утром [2]Маша [3]идет'), ('es-CL', '[1]Sofía [2]sale'), ('es-419', '[1]Sofía [2]sale'),
                                ('fr-FR', '[1]Ce [2]matin, [3]Léa [4]va')):
            with self.subTest(language=language):
                result = json.loads(Handler.mock_notes({'languageCode': language, 'chapter': {'story': story}}))
                self.assertTrue(result['glossary'])
        japanese = json.loads(Handler.mock_notes({'languageCode': 'ja-JP', 'chapter': {'story': '[1]行き[2]ます'}}))
        self.assertEqual([note['forms'] for note in japanese['glossary']], [['行きます']])
        explained = json.loads(Handler.mock_notes({'languageCode': 'de-DE', 'chapter': {'story': 'Markt'}},
                                                  'in natural Russian, including grammatical terms'))
        self.assertRegex(explained['glossary'][0]['meaning'], '[а-я]')

    def test_known_readings_and_unknown_fixture_failure(self):
        from types import SimpleNamespace
        handler = SimpleNamespace(server=SimpleNamespace(workspace=Path(__file__).resolve().parents[1]))
        result = json.loads(Handler.mock_readings(handler, {'spans': [{'id': 1, 'text': '今日'}, {'id': 9, 'text': '高'}]}))
        self.assertEqual(result['readings'], [{'id': 1, 'reading': 'きょう'}, {'id': 9, 'reading': 'たか'}])
        self.assertIn('error', json.loads(Handler.mock_readings(handler, {'spans': [{'id': 0, 'text': '未知'}]})))


if __name__ == '__main__':
    unittest.main()
