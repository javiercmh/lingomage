#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Local LingoMage server with optional offline mock or Codex ChatGPT inference."""
import argparse
import base64
import binascii
import json
import os
import queue
import re
import subprocess
import tempfile
import threading
import shutil
import signal
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from http.server import HTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit


def atomic_write(path, content):
    """Replace a workspace file only after its complete contents reach disk."""
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(dir=path.parent, prefix='.' + path.name + '-', delete=False) as output:
            temporary = Path(output.name)
            output.write(content)
            output.flush()
            os.fsync(output.fileno())
        os.replace(temporary, path)
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)


LOCAL_DATA_DIR = '.dev-data'
DEV_PREFERENCES = 'data/dev-preferences.json'


class DevServer(HTTPServer):
    # The server handles one request at a time, so connections queue while it works. Python's default backlog of 5
    # overflows when the app starts (about 50 modules fetched in parallel, often while the previous page's last
    # saves are still arriving), and the OS then resets connections: a module fails to load and the app never starts.
    request_queue_size = 128

    def __init__(self, address, workspace, ai_mode='off', codex='codex'):
        self.workspace = Path(workspace).resolve()
        # Learner files (the manifest's seedFiles) live in a gitignored folder, seeded from seedDefaults like a
        # fresh App² install, so browser sessions never change the committed seeds.
        self.local_data = self.workspace / LOCAL_DATA_DIR
        manifest = self.workspace / 'manifest.json'
        update = json.loads(manifest.read_text('utf-8')).get('app2Update', {}) if manifest.is_file() else {}
        self.seed_defaults = {name: update.get('seedDefaults', {}).get(name) for name in update.get('seedFiles', [])}
        self.redirected = set(self.seed_defaults) | {DEV_PREFERENCES}
        for name, default in self.seed_defaults.items():
            path = self.local_data / name
            if default is not None and not path.exists():
                atomic_write(path, (json.dumps(default, indent=2) + '\n').encode('utf-8'))
        self.ai_mode = ai_mode
        self.requests = {}
        self.request_lock = threading.Lock()
        # Up to six live requests run at once, like LingoMage's parallel note parts on App² (MAX_PARALLEL).
        self.ai_executor = ThreadPoolExecutor(max_workers=6, thread_name_prefix='lingomage-ai')
        self.app_server = None
        self.models = []
        self.codex = codex
        super().__init__(address, Handler)

    def server_close(self):
        if self.app_server:
            self.app_server.close()
        self.ai_executor.shutdown(wait=False, cancel_futures=True)
        super().server_close()

    def start_chatgpt(self):
        self.app_server = CodexAppServer(self.codex)
        try:
            self.app_server.start()
            account = self.app_server.call('account/read', {})
            info = account.get('account') if isinstance(account, dict) else None
            if not info or info.get('type') != 'chatgpt':
                raise RuntimeError('Codex is not signed in with ChatGPT. Run `codex login`, choose ChatGPT sign-in, then restart this server.')
            cursor = None
            while True:
                params = {'includeHidden': False}
                if cursor:
                    params['cursor'] = cursor
                result = self.app_server.call('model/list', params)
                self.models.extend(result.get('data') or [])
                cursor = result.get('nextCursor')
                if not cursor:
                    break
            if not self.models:
                raise RuntimeError('Codex returned no available models. Check your ChatGPT account and Codex configuration.')
        except Exception:
            self.app_server.close()
            self.app_server = None
            raise


class CodexAppServer:
    """Small JSON-RPC client for the local Codex app-server stdio protocol."""

    def __init__(self, executable):
        self.executable = executable
        self.process = None
        self.next_id = 0
        self.write_lock = threading.Lock()
        self.pending_lock = threading.Lock()
        self.pending = {}
        self.notifications = queue.Queue()
        # Notifications for one inference thread go to that thread's queue, so concurrent requests never
        # consume each other's turn/completed.
        self.thread_queues = {}
        self.reader = None
        self.failure = None
        self.home = None
        self.user_auth = None

    def _private_home(self):
        """A Codex home holding only the user's sign-in, so inference never loads instructions from it.

        Codex adds the user's global AGENTS.md (and config.toml extras such as plugins or instruction files) to
        every thread, and no thread or config option turns that off. Those instructions are meant for coding
        agents, not for LingoMage requests, and run_live_request refuses any thread that reports instruction
        sources. Linking only auth.json keeps the ChatGPT sign-in; close() copies a refreshed sign-in back.
        """
        user_home = Path(os.environ.get('CODEX_HOME') or Path.home() / '.codex').expanduser()
        self.user_auth = user_home / 'auth.json'
        if not self.user_auth.is_file():
            raise RuntimeError('Codex is not signed in. Run `codex login`, choose ChatGPT sign-in, then restart this server.')
        self.home = Path(tempfile.mkdtemp(prefix='lingomage-codex-home-'))
        (self.home / 'auth.json').symlink_to(self.user_auth.resolve())
        return self.home

    def _restore_auth(self):
        """If Codex replaced the linked auth.json with a refreshed copy, keep the user's sign-in current."""
        if not self.home:
            return
        private = self.home / 'auth.json'
        try:
            if private.is_file() and not private.is_symlink() and self.user_auth:
                target = self.user_auth.resolve()
                staged = target.with_name(f'.{target.name}.lingomage')
                shutil.copy2(private, staged)
                os.chmod(staged, 0o600)
                os.replace(staged, target)
        except OSError:
            pass
        shutil.rmtree(self.home, ignore_errors=True)
        self.home = None

    def start(self):
        environment = {**os.environ, 'CODEX_HOME': str(self._private_home())}
        try:
            self.process = subprocess.Popen(
                [
                    self.executable, 'app-server', '--stdio',
                    '-c', 'features.shell_tool=false',
                    '-c', 'features.web_search_request=false',
                    '-c', 'features.apply_patch_freeform=false',
                    '-c', 'mcp_servers={}',
                ],
                stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                stderr=subprocess.DEVNULL, text=True, encoding='utf-8', bufsize=1, env=environment,
            )
        except FileNotFoundError as error:
            self._restore_auth()
            raise RuntimeError('Codex CLI was not found. Install Codex and run `codex login` before using --chatgpt.') from error
        self.reader = threading.Thread(target=self._read, name='codex-app-server-reader', daemon=True)
        self.reader.start()
        self.call('initialize', {
            'clientInfo': {'name': 'lingomage-dev-server', 'title': 'LingoMage development server', 'version': '1.0'},
            'capabilities': {'experimentalApi': True},
        })
        self.notify('initialized', {})

    def _read(self):
        try:
            for line in self.process.stdout:
                try:
                    message = json.loads(line)
                except ValueError:
                    continue
                if 'id' in message and ('result' in message or 'error' in message):
                    with self.pending_lock:
                        waiter = self.pending.get(message['id'])
                    if waiter:
                        waiter['message'] = message
                        waiter['event'].set()
                elif message.get('method'):
                    if 'id' in message:
                        self._respond(message['id'], {'decision': 'decline'})
                    else:
                        thread_id = (message.get('params') or {}).get('threadId')
                        with self.pending_lock:
                            target = self.thread_queues.get(thread_id)
                        (target or self.notifications).put(message)
        except (OSError, ValueError):
            pass
        self.failure = RuntimeError('Codex app-server stopped unexpectedly. Restart it and try again.')
        with self.pending_lock:
            for waiter in self.pending.values():
                waiter['event'].set()
        self.notifications.put({'method': '__closed__'})
        with self.pending_lock:
            for target in self.thread_queues.values():
                target.put({'method': '__closed__'})

    def _write(self, value):
        if not self.process or self.process.poll() is not None:
            raise self.failure or RuntimeError('Codex app-server is unavailable.')
        with self.write_lock:
            self.process.stdin.write(json.dumps(value, ensure_ascii=False) + '\n')
            self.process.stdin.flush()

    def _respond(self, request_id, result):
        try:
            self._write({'jsonrpc': '2.0', 'id': request_id, 'result': result})
        except Exception:
            pass

    def subscribe(self, thread_id):
        with self.pending_lock:
            return self.thread_queues.setdefault(thread_id, queue.Queue())

    def unsubscribe(self, thread_id):
        with self.pending_lock:
            self.thread_queues.pop(thread_id, None)

    def notify(self, method, params):
        self._write({'jsonrpc': '2.0', 'method': method, 'params': params})

    def call(self, method, params, timeout=30):
        with self.pending_lock:
            self.next_id += 1
            request_id = self.next_id
            waiter = {'event': threading.Event(), 'message': None}
            self.pending[request_id] = waiter
        try:
            self._write({'jsonrpc': '2.0', 'id': request_id, 'method': method, 'params': params})
            if not waiter['event'].wait(timeout):
                raise RuntimeError(f'Codex app-server timed out during {method}.')
            message = waiter['message']
            if not message:
                raise self.failure or RuntimeError('Codex app-server stopped unexpectedly.')
            if 'error' in message:
                error = message['error']
                raise RuntimeError(error.get('message', f'Codex app-server rejected {method}.'))
            return message.get('result') or {}
        finally:
            with self.pending_lock:
                self.pending.pop(request_id, None)

    def close(self):
        if not self.process:
            self._restore_auth()
            return
        try:
            self.process.terminate()
            self.process.wait(timeout=2)
        except (OSError, subprocess.TimeoutExpired):
            try:
                self.process.kill()
            except OSError:
                pass
        for stream in (self.process.stdin, self.process.stdout):
            if stream:
                try:
                    stream.close()
                except OSError:
                    pass
        self._restore_auth()


def model_record(model):
    levels = []
    for level in model.get('supportedReasoningEfforts') or []:
        if isinstance(level, str):
            name = level
        else:
            name = level.get('reasoningEffort') or level.get('effort') or level.get('reasoning_effort')
        if name and name not in levels:
            levels.append(name)
    return {'id': model.get('id'), 'name': model.get('displayName') or model.get('id'), 'reasoningLevels': levels}


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(args[2].workspace), **kwargs)

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def send_head(self):
        # Always serve current source after edits, including files changed within one second.
        if 'If-Modified-Since' in self.headers:
            del self.headers['If-Modified-Since']
        name = unquote(urlsplit(self.path).path)
        target = self.workspace_path(name.lstrip('/')) if name != '/' else self.server.workspace
        if target.is_dir():
            for name in ('index.html', 'index.htm'):
                index = target / name
                if index.exists() and not index.resolve().is_relative_to(self.server.workspace):
                    raise PermissionError('Index escapes workspace')
        return super().send_head()

    def do_HEAD(self):
        try:
            self.validate_origin()
            path = unquote(urlsplit(self.path).path)
            if path != '/':
                self.workspace_path(path.lstrip('/'))
            super().do_HEAD()
        except (PermissionError, ValueError):
            self.send_error(403)

    def workspace_path(self, name):
        relative = Path(name)
        if not name or relative.is_absolute() or '..' in relative.parts:
            raise PermissionError('Invalid workspace path')
        path = (self.server.workspace / relative).resolve()
        if path == self.server.workspace or not path.is_relative_to(self.server.workspace):
            raise PermissionError('Path escapes workspace')
        return path

    def data_path(self, name):
        path = self.workspace_path(name)
        relative = path.relative_to(self.server.workspace).as_posix()
        return self.server.local_data / relative if relative in self.server.redirected else path

    def reply(self, value, status=200, raw=False):
        content = value.encode('utf-8') if raw else json.dumps(value).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'text/plain; charset=utf-8' if raw else 'application/json')
        self.send_header('Content-Length', str(len(content)))
        self.end_headers()
        self.wfile.write(content)

    def files(self):
        result = []
        for path in sorted(self.server.workspace.rglob('*')):
            if path.is_relative_to(self.server.local_data):
                continue
            name = path.relative_to(self.server.workspace).as_posix()
            if name in self.server.redirected:
                path = self.server.local_data / name
            if path.is_file() and path.resolve().is_relative_to(self.server.workspace):
                stat = path.stat()
                result.append(dict(name=name, size=stat.st_size, lastModified=int(stat.st_mtime * 1000)))
        return result

    def do_GET(self):
        self.handle_request(False)

    def do_POST(self):
        self.handle_request(True)

    def validate_origin(self):
        host = self.headers.get('Host', '')
        if host not in {f'localhost:{self.server.server_port}', f'127.0.0.1:{self.server.server_port}'}:
            raise PermissionError('Invalid host')
        origin = self.headers.get('Origin')
        if origin and origin != f'http://{host}':
            raise PermissionError('Invalid origin')

    def handle_request(self, post):
        parsed = urlsplit(self.path)
        params = parse_qs(parsed.query, keep_blank_values=True)
        param = lambda key, default='': params.get(key, [default])[0]
        try:
            # Reject cross-origin writes, including browser requests to localhost.
            self.validate_origin()
            if parsed.path == '/__bridge/info' and not post:
                return self.reply(dict(server='app2-demo-dev', mockAi=self.server.ai_mode == 'mock', liveAi=self.server.ai_mode == 'chatgpt'))
            if not parsed.path.startswith('/__bridge/'):
                if post:
                    return self.reply('Not found', 404)
                if unquote(parsed.path) != '/':
                    self.workspace_path(unquote(parsed.path).lstrip('/'))
                return super().do_GET()
            action = parsed.path.removeprefix('/__bridge/')
            body = b''
            if post:
                length = int(self.headers.get('Content-Length', '0'))
                if not 0 <= length <= 32 * 1024 * 1024:
                    return self.reply('Request too large', 413)
                body = self.rfile.read(length)
            if action == 'ai' and post:
                command = json.loads(body)
                if not isinstance(command, dict):
                    raise ValueError('Expected AI command object')
                return self.ai(command)
            if action in {'readFile', 'writeFile', 'writeFileBase64', 'deleteFile'}:
                path = self.data_path(param('name'))
                if action == 'readFile' and not post:
                    return self.reply(path.read_text('utf-8') if path.is_file() else '', raw=True)
                if action == 'deleteFile' and post:
                    path.unlink(missing_ok=True)
                    return self.reply(True)
                if action in {'writeFile', 'writeFileBase64'} and post:
                    if action == 'writeFileBase64':
                        text = body.decode('utf-8')
                        if text.startswith('data:'):
                            header, text = text.split(',', 1)
                            if not header.endswith(';base64'):
                                raise ValueError('Expected base64 data URL')
                        body = base64.b64decode(text, validate=True)
                    else:
                        body.decode('utf-8')
                    atomic_write(path, body)
                    return self.reply(True)
            if action in {'loadState', 'saveState', 'removeState'}:
                path = self.data_path(DEV_PREFERENCES)
                prefs = json.loads(path.read_text('utf-8')) if path.exists() else {}
                if action == 'loadState' and not post:
                    return self.reply(prefs.get(param('key'), param('fallback')), raw=True)
                if post and action in {'saveState', 'removeState'}:
                    if action == 'saveState':
                        prefs[param('key')] = body.decode('utf-8')
                    else:
                        prefs.pop(param('key'), None)
                    atomic_write(path, json.dumps(prefs, indent=2).encode('utf-8'))
                    return self.reply(True)
            if action == 'listFiles' and not post:
                return self.reply(self.files())
            if action == 'storageStats' and not post:
                files = self.files()
                disk = shutil.disk_usage(self.server.workspace)
                return self.reply(dict(usableSpaceBytes=disk.free, totalSpaceBytes=disk.total,
                                       appFilesCount=len(files), appFilesBytes=sum(f['size'] for f in files)))
            self.reply('Not found', 404)
        except PermissionError as error:
            self.reply(str(error), 403)
        except (ValueError, UnicodeError, binascii.Error) as error:
            self.reply(str(error), 400)
        except OSError as error:
            self.reply(str(error), 500)

    def ai(self, command):
        def fail(code, message):
            self.reply(dict(error=dict(code=code, message=message)), 400)
        if self.server.ai_mode == 'off':
            return fail('provider', 'Development AI is disabled. Start with --mock-ai or --chatgpt.')
        action = command.get('action')
        if action == 'capabilities':
            # The development server has no operation sessions; this is the exact answer of an App² host without them.
            return fail('invalid_request', 'Unsupported AI command.')
        if action == 'providers':
            if self.server.ai_mode == 'mock':
                return self.reply(dict(providers=[dict(id='chatgpt', name='Development mock', connected=True)]))
            connected = self.server.app_server is not None
            return self.reply(dict(providers=[dict(id='chatgpt', name='ChatGPT via Codex', connected=connected)]))
        if action == 'models':
            if command.get('providerId') != 'chatgpt':
                return fail('provider', 'Unknown provider')
            if self.server.ai_mode == 'mock':
                return self.reply(dict(models=[dict(id='development-mock', name='Development mock (offline)', reasoningLevels=[])]))
            return self.reply(dict(models=[model_record(item) for item in self.server.models if item.get('id')]))
        if action == 'start':
            data = command.get('data') or {}
            if not isinstance(data, dict):
                return fail('invalid_request', 'Expected request data object')
            if data.get('providerId') != 'chatgpt' or not isinstance(data.get('model'), str) or not isinstance(data.get('input'), str):
                return fail('invalid_request', 'Select a ChatGPT model and provide a text input')
            if self.server.ai_mode == 'mock' and (data.get('model') != 'development-mock' or data.get('reasoningEffort')):
                return fail('invalid_request', 'Select the development mock model without reasoning effort')
            images = data.get('images')
            if images is not None and not (
                isinstance(images, list) and len(images) <= 4 and all(
                    isinstance(item, dict) and isinstance(item.get('mimeType'), str) and isinstance(item.get('data'), str)
                    for item in images)):
                return fail('invalid_request', 'images must be a list of at most four {mimeType, data} objects')
            if images and self.server.ai_mode != 'mock':
                return fail('invalid_request', 'The development ChatGPT bridge cannot read photos')
            if self.server.ai_mode == 'chatgpt' and not any(item.get('id') == data['model'] for item in self.server.models):
                return fail('invalid_request', 'The selected ChatGPT model is not available from Codex.')
            with self.server.request_lock:
                request_id = ('mock-' if self.server.ai_mode == 'mock' else 'codex-') + uuid.uuid4().hex
                request = {'ready': None, 'text': None, 'error': None, 'cancelled': False}
                self.server.requests[request_id] = request
            if self.server.ai_mode == 'chatgpt':
                self.server.ai_executor.submit(self.run_live_request, request_id, data)
                return self.reply(request_id)
            try:
                request_data = json.loads(data.get('input', '{}'))
            except (TypeError, ValueError):
                request_data = {}
            if not isinstance(request_data, dict) or not request_data:
                request_data = draft_request(data.get('input'))
            if isinstance(request_data.get('languageCode'), str):
                request_data['languageCode'] = fixture_language(request_data['languageCode'])
            if images:
                response_text = self.mock_photo(len(images))
            elif request_data.get('kind') == 'summary':
                # Memory version 3: the answer lists changes only. The mock adds one minor event per piece
                # (never dropping any), so long stories reach the compaction step as with a real model.
                chunk = request_data.get('chapterChunk', '')
                response_text = json.dumps({
                    'newEvents': [{'ref': 'e1', 'event': chunk[:500], 'importance': 'minor', 'who': [], 'causes': [], 'threads': []}],
                    'situation': [chunk[-500:]],
                })
            elif request_data.get('kind') == 'memory-compact':
                previous = [arc for arc in request_data.get('previousArcs', []) if isinstance(arc, dict)]
                events = [event for event in request_data.get('events', []) if isinstance(event, dict)]
                arcs = [{'text': str(arc.get('text', '')), 'covers': list(arc.get('covers', []))} for arc in previous]
                if events:
                    # Whole words only: a cut name would fail the no-new-names check.
                    arcs.append({'text': ' '.join(self.mock_words(str(event.get('event', '')), 60) for event in events), 'covers': [event.get('id') for event in events]})
                response_text = json.dumps({'arcs': arcs})
            elif request_data.get('kind') == 'language-plan':
                code = fixture_language(request_data.get('languageCode', 'de'))
                # Three words and one grammar focus, so the waiting card's vocabulary warm-up has cards to show.
                plans = {
                    'de': ([('Markt', 'market'), ('kaufen', 'to buy'), ('frisch', 'fresh')], ('zum Markt', 'zu + dem: going to a place.')),
                    'en': ([('market', 'an open place where people buy and sell goods'), ('stroll', 'to walk slowly and comfortably'), ('outing', 'a short trip taken for enjoyment')], ('pick up', 'phrasal verb: to take or buy something')),
                    'ja': ([('公園', 'park', 'こうえん'), ('買う', 'to buy', 'かう'), ('パン', 'bread')], ('〜に行く', 'に marks where someone goes.')),
                    'ru': ([('рынок', 'market', 'ры\u0301нок'), ('купить', 'to buy', 'купи\u0301ть'), ('свежий', 'fresh', 'све\u0301жий')], ('на рынок', 'на + accusative: going to a place.')),
                    'fr': ([('marché', 'market'), ('acheter', 'to buy'), ('frais', 'fresh')], ('aller au marché', 'au = à + le: going to a place.')),
                    'es-CL': ([('feria', 'market'), ('comprar', 'to buy'), ('fresco', 'fresh')], ('ir a la feria', 'ir a + place: going somewhere.')),
                    'es-419': ([('mercado', 'market'), ('comprar', 'to buy'), ('fresco', 'fresh')], ('ir al mercado', 'al = a + el: going to a place.')),
                }
                words, (focus, explanation) = plans.get(code, plans['de'])
                topics = request_data.get('grammarTopics') or [{'id': 'asked'}]
                goals = request_data.get('communicativeGoals')
                goal = {'topic': goals[0]['id'], 'focus': 'Offline fixture'} if goals else None
                vocabulary = [{'word': item[0], 'meaning': item[1], **({'reading': item[2]} if len(item) > 2 else {})} for item in words]
                response_text = json.dumps({'communicativeGoal': goal, 'vocabulary': vocabulary, 'grammar': [{'topic': topics[0]['id'], 'focus': focus, 'explanation': explanation}], 'guidance': 'Offline fixture: clear references and contextual support.'}, ensure_ascii=False)
            elif request_data.get('kind') in {'polish', 'language-edit'}:
                response_text = json.dumps({'title': request_data.get('title', ''), 'story': request_data.get('story', '')}, ensure_ascii=False)
            elif request_data.get('kind') == 'readings':
                response_text = self.mock_readings(request_data)
            elif request_data.get('kind') == 'notes':
                response_text = self.mock_notes(request_data, data.get('instructions') or '')
            elif request_data.get('kind') == 'question':
                questions = [
                    ('Was machen sie nach dem Markt?', 'What do they do after the market?'),
                    ('Was kaufen sie dort?', 'What do they buy there?'),
                    ('Warum gehen sie auf den Markt?', 'Why do they go to the market?'),
                ]
                q, tr = questions[len(request_data.get('asked', [])) % len(questions)]
                response_text = json.dumps({'question': q, 'translation': tr, 'answer': [1],
                                            'sample': 'Anna kauft Brot auf dem Markt.', 'words': [{'word': 'Markt', 'meaning': 'market', 'form': 'Markt'}, {'word': 'kaufen', 'meaning': 'to buy', 'form': 'kauft'}]}, ensure_ascii=False)
            elif request_data.get('kind') == 'check':
                # Deterministic feedback: a fix is offered only for a word the answer really contains, as the app requires.
                answer = str(request_data.get('answer', ''))
                fixes = [{'quote': 'gehen', 'fix': 'gehen zusammen', 'why': 'Mock correction: say that they go together.'}] if 'gehen' in answer else []
                response_text = json.dumps({'verdict': 'partly' if fixes else 'right',
                                            'note': 'Mock feedback: your answer names the place. The story also says who goes there.',
                                            'fixes': fixes}, ensure_ascii=False)
            elif request_data.get('kind') == 'define':
                response_text = self.mock_define(request_data)
            elif request_data.get('kind') in {'explain', 'translate', 'examples'}:
                response_text = self.mock_help(request_data)
            else:
                response_text = self.mock_story(json.dumps(request_data))
            request['ready'] = time.monotonic() + 1.5
            request['text'] = response_text
            return self.reply(request_id)
        request_id = command.get('requestId')
        if not isinstance(request_id, str):
            return fail('invalid_request', 'Expected request ID')
        request = self.server.requests.get(request_id)
        if request is None:
            return fail('not_found', 'Request not found')
        if action == 'result':
            if request.get('error'):
                return fail(request['error'].get('code', 'provider'), request['error'].get('message', 'ChatGPT request failed.'))
            if request.get('text') is None or (request.get('ready') and time.monotonic() < request['ready']):
                return self.reply(None)
            return self.reply(request['text'])
        if action in {'cancel', 'acknowledge'}:
            if action == 'acknowledge' and request.get('text') is None and not request.get('error'):
                return fail('invalid_request', 'Request is still running')
            if action == 'cancel' and self.server.ai_mode == 'chatgpt':
                request['cancelled'] = True
                if request.get('threadId') and request.get('turnId'):
                    try:
                        self.server.app_server.call('turn/interrupt', {'threadId': request['threadId'], 'turnId': request['turnId']}, timeout=5)
                    except Exception:
                        pass
            with self.server.request_lock:
                self.server.requests.pop(request_id, None)
            self.cleanup_live_request(request)
            return self.reply(True)
        return fail('invalid_request', 'Unknown action')

    def run_live_request(self, request_id, data):
        request = self.server.requests.get(request_id)
        if not request:
            return
        app_server = self.server.app_server
        try:
            workdir = tempfile.mkdtemp(prefix='lingomage-codex-')
            request['workdir'] = workdir
            thread = app_server.call('thread/start', {
                'ephemeral': True,
                'cwd': workdir,
                'runtimeWorkspaceRoots': [],
                'baseInstructions': '',
                'developerInstructions': data.get('instructions') or 'Answer the user request directly. Do not use tools, browse, or execute commands.',
                'approvalPolicy': 'never',
                'sandbox': 'read-only',
                'model': data['model'],
                'selectedCapabilityRoots': [],
            })
            thread_id = (thread.get('thread') or {}).get('id')
            if not thread_id:
                raise RuntimeError('Codex did not create an isolated inference thread.')
            if thread.get('instructionSources'):
                raise RuntimeError('Codex loaded project instructions into the isolated inference thread.')
            request['threadId'] = thread_id
            notifications = app_server.subscribe(thread_id)
            if request.get('cancelled'):
                return
            turn = app_server.call('turn/start', {
                'threadId': thread_id,
                'input': [{'type': 'text', 'text': data['input']}],
                'model': data['model'],
                'effort': data.get('reasoningEffort') or None,
                'cwd': workdir,
                'runtimeWorkspaceRoots': [],
                'approvalPolicy': 'never',
            })
            turn_value = turn.get('turn') or {}
            request['turnId'] = turn_value.get('id')
            if request.get('cancelled') and request['turnId']:
                try:
                    app_server.call('turn/interrupt', {'threadId': thread_id, 'turnId': request['turnId']}, timeout=5)
                except Exception:
                    pass
                return
            if turn_value.get('status') in {'completed', 'failed', 'interrupted'}:
                self.finish_live_request(request, turn_value)
                return
            while not request.get('cancelled'):
                try:
                    message = notifications.get(timeout=0.5)
                except queue.Empty:
                    if app_server.failure:
                        raise app_server.failure
                    continue
                method = message.get('method')
                params = message.get('params') or {}
                if method == 'turn/completed' and params.get('threadId') == thread_id:
                    self.finish_live_request(request, params.get('turn') or {})
                    return
                if method == 'error' and params.get('threadId') == thread_id:
                    if params.get('willRetry'):  # Codex is reconnecting, for example after a brief rate limit.
                        continue
                    detail = params.get('error') or {}
                    raise RuntimeError(detail.get('message') or params.get('message') or 'ChatGPT request failed.')
                if method == '__closed__':
                    raise app_server.failure or RuntimeError('Codex app-server stopped unexpectedly.')
        except Exception as error:
            if not request.get('cancelled'):
                request['error'] = {'code': 'provider', 'message': str(error)}
        finally:
            if request.get('threadId'):
                app_server.unsubscribe(request['threadId'])
            if request.get('cancelled'):
                self.cleanup_live_request(request)

    @staticmethod
    def finish_live_request(request, turn):
        status = turn.get('status')
        if status != 'completed':
            error = turn.get('error') or {}
            message = error.get('message') if isinstance(error, dict) else str(error)
            request['error'] = {'code': 'provider', 'message': message or f'ChatGPT request {status or "failed"}.'}
            return
        texts = []
        for item in turn.get('items') or []:
            if item.get('type') in {'agentMessage', 'assistantMessage'} and isinstance(item.get('text'), str):
                texts.append(item['text'])
        if not texts:
            request['error'] = {'code': 'provider', 'message': 'Codex completed the request without a text response.'}
        else:
            request['text'] = '\n'.join(texts)

    @staticmethod
    def cleanup_live_request(request):
        workdir = request.pop('workdir', None)
        if workdir:
            shutil.rmtree(workdir, ignore_errors=True)

    def mock_help(self, data):
        """Render fixed examples of the response contract; never perform inference."""
        fixtures = json.loads((self.server.workspace / 'data/reader-help-fixtures.json').read_text())
        fixture = fixtures.get(data.get('languageCode'), fixtures['de'])
        source = str(data.get('sourceText', ''))
        passage = str(data.get('passage', ''))
        action = data.get('action', 'initial')
        utf16_len = lambda text: len(text.encode('utf-16-le')) // 2
        context_index = source.find(fixture['context'])
        expected_start = utf16_len(source[:context_index]) + utf16_len(fixture['context'][:fixture['selectionStart']]) if context_index >= 0 else -1
        matched = passage == fixture['selection'] and data.get('start') == expected_start and data.get('end') == expected_start + utf16_len(passage)
        if action in {'detail', 'examples'} and not matched:
            return json.dumps({'explanation': 'This selection has no dedicated offline follow-up fixture. Connect a model in App² to request help for this passage.'})
        if action == 'examples':
            examples = [{key: value for key, value in sample.items() if key != 'segments'}
                        for sample in fixture['examples']]
            return json.dumps({'examples': examples}, ensure_ascii=False)
        if action == 'detail':
            return json.dumps({'explanation': fixture['detail']}, ensure_ascii=False)
        context = fixture['context'] if matched else str(data.get('sentence', passage))
        start = source.find(context)
        explanation = fixture['explanation'] if matched else 'This selection has no dedicated offline explanation fixture. Connect a model in App² to request an explanation for this passage.'
        return json.dumps({'contextStart': utf16_len(source[:start]) if start >= 0 else -1,
                           'contextEnd': utf16_len(source[:start]) + utf16_len(context) if start >= 0 else -1,
                           'contextTranslation': '', 'explanation': explanation}, ensure_ascii=False)

    @staticmethod
    def mock_photo(count):
        """Return a labeled-fixture transcription of a photographed page, with one unreadable word."""
        return ('Ein kleiner Ausflug\n\n'
                'Am Morgen gehen Mia und Leo zum Markt. Sie sehen viele Menschen und hören leise [?] Musik.\n\n'
                'Mia kauft Brot, und Leo findet einen roten Ball.')

    @staticmethod
    def mock_story(raw_input):
        """Return a deterministic, labeled-fixture story for the LingoMage preview."""
        try:
            data = json.loads(raw_input)
        except (TypeError, ValueError):
            data = {}
        code = fixture_language(data.get('languageCode'))
        words = data.get('targetWords') if isinstance(data.get('targetWords'), list) else []
        words = [str(word) for word in words[:10]]
        samples = {
            'de': ('Ein kleiner Ausflug', 'Am Morgen gehen Mia und Leo zum Markt. Sie sehen viele Menschen und hören leise Musik. Mia kauft Brot und Leo findet einen roten Ball. Zusammen gehen sie zum Fluss. Die Sonne scheint, und der Tag ist sehr schön. Am Abend erzählen sie ihrer Familie von dem kleinen Ausflug.'),
            'en': ('A Quiet Morning', 'In the morning, Maya and Sam walk to the market. They see many people and hear soft music. Maya buys fresh bread and Sam picks up a red ball. Together they stroll along the river. The sun is bright, and the breeze feels warm. In the evening, they tell their family about the outing.'),
            'ja': ('小さな一日', '今日はミアが町へ行きます。\n店でパンを買います。友だちと公園で話します。\n空は青く、風はやさしいです。\n二人は笑って家へ帰ります。'),
            'ru': ('Небольшая прогулка', 'Утром Маша идет на рынок. Там она встречает друга и покупает хлеб. Потом они гуляют у реки и слушают музыку. День теплый и спокойный. Вечером Маша возвращается домой и рассказывает семье о прогулке.'),
            'fr': ('Une petite promenade', 'Ce matin, Léa va au marché. Elle voit beaucoup de monde et entend de la musique. Léa achète du pain frais et retrouve son ami Hugo. Ils se promènent au bord de l’eau. Le soleil brille et il fait doux. Le soir, Léa raconte sa journée à sa famille.'),
            'es-CL': ('Una tarde tranquila', 'Sofía sale a caminar por el barrio. Pasa por una feria y compra pan y palta. Después se junta con una amiga en una plaza. Conversan un rato y miran el cielo. Cuando baja el sol, vuelven a casa contentas.'),
            # Words used in every Spanish-speaking country, for es-419 and the regions without a sample of their own.
            'es-419': ('Una tarde tranquila', 'Sofía sale a caminar por el parque. Pasa por el mercado y compra pan y flores. Después se encuentra con una amiga. Hablan un rato y miran el cielo. Cuando baja el sol, vuelven a casa contentas.'),
        }
        title, story = samples.get(code, samples['de'])
        notes = {
            'de': [('Ausflug', 'outing', 'Ausflug'), ('Markt', 'market', 'Markt')],
            'en': [('outing', 'a short trip taken for enjoyment', 'outing'), ('stroll', 'to walk slowly and comfortably', 'stroll')],
            'ja': [('公園', 'park', '公園'), ('買う', 'to buy', '買います')],
            'ru': [('рынок', 'market', 'рынок'), ('хлеб', 'bread', 'хлеб')],
            'fr': [('marché', 'market', 'marché'), ('pain', 'bread', 'pain')],
            'es-CL': [('feria', 'market', 'feria'), ('palta', 'avocado', 'palta')],
            'es-419': [('mercado', 'market', 'mercado'), ('flor', 'flower', 'flores')],
        }
        glossary = [{'word': word, 'meaning': meaning, 'forms': [form]}
                    for word, meaning, form in notes.get(code, notes['de'])]
        glossary.extend({'word': word, 'meaning': f'Development example for {word}', 'forms': [word]}
                        for word in words if word in story)
        return json.dumps({'title': title, 'story': story, 'glossary': glossary}, ensure_ascii=False)

    def mock_readings(self, data):
        """Known fixture pronunciations only; unknown spans fail explicitly."""
        known = {'小': 'ちい', '一日': 'いちにち', '今日': 'きょう', '町': 'まち',
                 '行': 'い', '店': 'みせ', '買': 'か', '友': 'とも', '公園': 'こうえん',
                 '話': 'はな', '空': 'そら', '青': 'あお', '風': 'かぜ', '二人': 'ふたり',
                 '笑': 'わら', '家': 'いえ', '帰': 'かえ'}
        fixtures = json.loads((self.server.workspace / 'data/reader-help-fixtures.json').read_text())
        for example in fixtures['ja']['examples']:
            for segment in example.get('segments', []):
                if segment.get('reading'):
                    known[segment['text']] = segment['reading']
        readings = []
        for span in data.get('spans', []):
            reading = known.get(span.get('text'))
            if reading is None:
                return json.dumps({'error': 'This kanji span has no offline reading fixture.'})
            readings.append({'id': span['id'], 'reading': reading})
        return json.dumps({'readings': readings}, ensure_ascii=False)

    @staticmethod
    def mock_words(text, limit):
        return text if len(text) <= limit else text[:limit].rsplit(' ', 1)[0]

    @staticmethod
    def mock_define(data):
        """One offline note on the whole word or words around the selection."""
        text = data.get('chapter', {}).get('story', '')
        start, end = data.get('start', 0), data.get('end', 0)
        while start > 0 and text[start - 1].isalnum():
            start -= 1
        while end < len(text) and text[end].isalnum():
            end += 1
        form = text[start:end].strip() or data.get('passage', '')
        return json.dumps({'glossary': [{'word': form, 'meaning': f'Offline fixture: the meaning of "{form}" in this sentence.', 'forms': [form]}]}, ensure_ascii=False)

    @staticmethod
    def mock_notes(data, instructions=''):
        """Broad offline notes for the fixed fixture, never new prose."""
        notes = json.loads((Path(__file__).parent / 'data/reader-note-fixtures.json').read_text())
        text = data.get('chapter', {}).get('story', '')
        text = re.sub(r'\[\d+\]', '', text)  # the app numbers every chapter word
        focus = data.get('focus')
        if isinstance(focus, dict) and isinstance(focus.get('text'), str):
            text = re.sub(r'\[\d+\]', '', focus['text'])  # a split notes part: only forms in this part's paragraphs
        # The app refuses notes that are not in the script of the chosen explanation language.
        label = next((label for name, label in (('Japanese', '例：'), ('Russian', 'Пример: '))
                      if f'in natural {name}, including' in instructions), '')
        glossary = [{'word': word, 'meaning': label + meaning, 'forms': [form]}
                    for word, meaning, form in notes.get(fixture_language(data.get('languageCode')), []) if form in text]
        return json.dumps({'glossary': glossary}, ensure_ascii=False)



def draft_request(text):
    """The first draft of a new story (A1 to B1, N5 to N3) is asked for in plain words, not JSON: read its language."""
    match = re.match(r'Write a story for a learner of (\w+) at ', str(text or ''))
    locale = re.search(r'^Write for the locale ([\w-]+)\.', str(text or ''), re.M)
    if not match:
        return {}
    if locale:
        return {'languageCode': locale[1]}
    codes = {'German': 'de', 'English': 'en', 'Japanese': 'ja', 'Russian': 'ru', 'Spanish': 'es-419', 'French': 'fr'}
    return {'languageCode': codes.get(match[1], 'de')}


def fixture_language(code):
    """The offline fixtures' key for a language tag the app sends (de-DE, ja-JP); Spanish has Chilean ones, and neutral ones for other regions."""
    base = str(code or '').split('-')[0]
    return base if base != 'es' else 'es-CL' if code == 'es-CL' else 'es-419'


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('port', nargs='?', type=int, default=8888)
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument('--mock-ai', action='store_true', help='Enable deterministic offline AI responses')
    modes.add_argument('--chatgpt', action='store_true', help='Use ChatGPT through the local Codex CLI login')
    parser.add_argument('--codex', default='codex', help='Codex CLI executable for --chatgpt (default: codex)')
    args = parser.parse_args()
    ai_mode = 'mock' if args.mock_ai else 'chatgpt' if args.chatgpt else 'off'
    server = DevServer(('127.0.0.1', args.port), Path(__file__).parent, ai_mode, args.codex)
    if args.chatgpt:
        try:
            server.start_chatgpt()
        except Exception as error:
            server.server_close()
            parser.error(str(error))
    # A terminated server (an agent or script stopping it) cleans up like Ctrl+C, so the private Codex home goes too.
    signal.signal(signal.SIGTERM, lambda *_: (_ for _ in ()).throw(KeyboardInterrupt()))
    with server:
        print(f'LingoMage: http://localhost:{server.server_port}', flush=True)
        print(f'Serving app files from: {server.workspace}', flush=True)
        print(f'Learner data (stories, settings, history): {server.local_data}', flush=True)
        if ai_mode == 'mock':
            print('Development mock AI: enabled (offline; no provider usage)', flush=True)
        elif ai_mode == 'chatgpt':
            print('Development ChatGPT AI: enabled through Codex CLI; requests may use your ChatGPT plan.', flush=True)
        else:
            print('Development AI: disabled', flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            print('\nServer stopped.')
