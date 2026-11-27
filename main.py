"""
WordMaster Desktop Application Launcher.

Uses PyWebView to embed the web frontend in a native Windows window.
- No address bar, no browser dependency
- Native window controls (minimize, maximize, close)
- Auto-starts/stops the FastAPI backend
- JS→Python bridge for native file dialogs and progress reporting
"""

import sys
import os
import time
import socket
import threading
import logging
import json
import http.client
import re
from pathlib import Path
from logging.handlers import RotatingFileHandler

# ─── Paths ──────────────────────────────────────────────────────
if getattr(sys, "frozen", False):
    BASE_DIR = Path(sys._MEIPASS)
else:
    BASE_DIR = Path(__file__).resolve().parent

BACKEND_DIR = BASE_DIR / "server"
FRONTEND_DIR = BASE_DIR / "web"

sys.path.insert(0, str(BACKEND_DIR))

from logging_config import startup_log  # noqa: E402
from platform_paths import user_data_dir  # noqa: E402

# ─── Logging ────────────────────────────────────────────────────
DATA_DIR = user_data_dir()
DATA_DIR.mkdir(parents=True, exist_ok=True)
STARTUP_BACKGROUND = DATA_DIR / 'startup-background.txt'


def startup_background():
    try:
        value = STARTUP_BACKGROUND.read_text(encoding='ascii').strip()
        if re.fullmatch(r'#[0-9a-fA-F]{6}', value):
            return value
    except (OSError, UnicodeError):
        pass
    return '#F1F0ED'

log_handlers = [
    RotatingFileHandler(DATA_DIR / "desktop.log", maxBytes=2 * 1024 * 1024,
                        backupCount=2, encoding="utf-8"),
]
if sys.stderr:
    log_handlers.append(logging.StreamHandler())

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    handlers=log_handlers,
)
logger = logging.getLogger("WordMaster.Desktop")
_native_icon_handles = []


def loopback_get(port: int, path: str, timeout: float) -> tuple[int, bytes]:
    """Probe the bundled HTTP server without initializing HTTPS or system proxies."""
    connection = http.client.HTTPConnection("127.0.0.1", port, timeout=timeout)
    try:
        connection.request("GET", path)
        response = connection.getresponse()
        return response.status, response.read()
    finally:
        connection.close()


def webview_storage_path(data_dir: Path) -> Path:
    """One browser profile regardless of the backend's available port."""
    return Path(data_dir) / "webview" / "profile"


# Backend startup budget — generous enough for a slow first launch (fresh DB
# creation, 40k+ word parsing, antivirus scanning the extracted EXE) without
# masking a real crash: the poll exits early the moment the thread errors out.
BACKEND_START_TIMEOUT = 45.0   # seconds
BACKEND_POLL_INTERVAL = 0.15   # seconds


def reserve_backend_socket(start=8000, end=8020):
    """Reserve ownership before starting; never connect a new UI to an old server."""
    from frontend_assets import frontend_log
    for port in range(start, end + 1):
        sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        try:
            if hasattr(socket, 'SO_EXCLUSIVEADDRUSE'):
                sock.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
            sock.bind(('127.0.0.1', port))
            sock.listen(128)
            return sock
        except OSError:
            sock.close()
            owner = 'unknown'
            try:
                status, body = loopback_get(port, '/health', .3)
                if status == 200:
                    data = json.loads(body)
                    if data.get('application') == 'WordMaster':
                        owner = 'WordMaster'
                    elif data.get('status') == 'ok':
                        owner = 'unverified_legacy_service'
            except Exception:
                pass
            frontend_log('occupied_port_skipped', port=port, owner=owner)
    raise RuntimeError(f'No free port in range {start}-{end}')


def find_free_port(start=8000, end=8020):
    # Compatibility for scripts; production keeps the reserved socket open.
    sock = reserve_backend_socket(start, end)
    port = sock.getsockname()[1]
    sock.close()
    return port


class BackendHandle:
    def __init__(self, sock):
        self.socket = sock
        self.port = sock.getsockname()[1]
        self.server = None
        self.thread = None
        self.stopping = False
        self.build_id = None
        self.instance_id = None

    def stop(self):
        from frontend_assets import frontend_log
        self.stopping = True
        if self.server:
            self.server.should_exit = True
        if self.thread:
            self.thread.join(timeout=8)
            if self.thread.is_alive() and self.server:
                self.server.force_exit = True
                self.thread.join(timeout=2)
        self.socket.close()
        frontend_log('http_server_stopped', port=self.port,
                     thread_alive=bool(self.thread and self.thread.is_alive()))


def start_backend(port=None):
    import uvicorn
    import uuid
    from frontend_assets import frontend_log
    sock = reserve_backend_socket(port, port) if port is not None else reserve_backend_socket()
    handle = BackendHandle(sock)
    handle.instance_id = uuid.uuid4().hex
    errors = {}

    def run_server():
        try:
            from app import app
            app.state.instance_id = handle.instance_id
            handle.bundle = app.state.frontend
            handle.build_id = handle.bundle.build_id
            handle.server = uvicorn.Server(uvicorn.Config(app, log_level='warning', timeout_graceful_shutdown=3))
            if not handle.stopping:
                handle.server.run(sockets=[sock])
        except BaseException as exc:
            errors['exc'] = exc

    handle.thread = threading.Thread(target=run_server, daemon=True, name='WordMaster-Backend')
    handle.thread.start()
    frontend_log('http_server_starting', port=handle.port)
    deadline = time.monotonic() + BACKEND_START_TIMEOUT
    last_probe = "no response"
    reported_probe = None
    try:
        while time.monotonic() < deadline:
            if errors:
                raise _backend_failure(handle.port, errors['exc'])
            try:
                phase = 'health'
                status, body = loopback_get(handle.port, '/health', .5)
                data = json.loads(body) if status == 200 else {}
                if (data.get('instance_id') == handle.instance_id and
                        data.get('frontend_build') == handle.build_id and data.get('status') == 'ok'):
                    # Verify the actual HTTP delivery, not just filesystem existence.
                    for name, expected in handle.bundle.files.items():
                        if name.endswith(('.html', '.js', '.css')):
                            phase = f'asset:{name}'
                            asset_status, asset_body = loopback_get(handle.port, '/' + name, 3)
                            if asset_status != 200 or asset_body != expected:
                                raise RuntimeError(f'HTTP frontend verification failed: {name}')
                    frontend_log('http_server_ready', port=handle.port, build=handle.build_id)
                    return handle
                last_probe = ('health mismatch: status=%s instance=%s build=%s' %
                              (data.get('status'), data.get('instance_id') == handle.instance_id,
                               data.get('frontend_build') == handle.build_id))
            except (OSError, ValueError, http.client.HTTPException) as exc:
                last_probe = (f'{phase}: {type(exc).__name__} code={getattr(exc, "code", "")} '
                              f'error={str(exc)[:240]}')
            if last_probe != reported_probe:
                frontend_log('readiness_probe_failed', port=handle.port, reason=last_probe)
                reported_probe = last_probe
            time.sleep(BACKEND_POLL_INTERVAL)
        raise RuntimeError(f'Backend readiness timed out after {BACKEND_START_TIMEOUT}s ({last_probe})')
    except BaseException as exc:
        frontend_log('startup_failed', error=str(exc))
        handle.stop()
        raise


def _backend_failure(port: int, exc: BaseException) -> RuntimeError:
    """Turn a captured backend exception into a clear, actionable error."""
    text = str(exc)
    lowered = text.lower()
    if "address already in use" in lowered or "errno 98" in lowered or "10048" in lowered:
        startup_log(f"backend FAILED: port {port} already in use")
        return RuntimeError(
            f"Backend failed to start: port {port} is already in use by another process."
        )
    startup_log(f"backend FAILED: {type(exc).__name__}: {text}")
    return RuntimeError(
        f"Backend process exited during startup: {type(exc).__name__}: {text}"
    )


def create_icon() -> str | None:
    """Return path to the WordMaster icon."""
    icon_path = BASE_DIR / "icon.ico"
    if icon_path.exists():
        return str(icon_path)
    logger.warning(f"Icon not found: {icon_path}")
    return None


def set_windows_window_icon(icon_path: str | None):
    """Apply the bundled icon to the native WinForms title bar on Windows."""
    if os.name != "nt" or not icon_path:
        return
    try:
        import ctypes

        user32 = ctypes.windll.user32
        image_icon = 1
        lr_loadfromfile = 0x0010
        lr_defaultsize = 0x0040
        wm_seticon = 0x0080

        hwnd = user32.FindWindowW(None, "WordMaster")
        if not hwnd:
            logger.warning("Native WordMaster window handle not found")
            return
        handle = user32.LoadImageW(
            None,
            icon_path,
            image_icon,
            0,
            0,
            lr_loadfromfile | lr_defaultsize,
        )
        if handle:
            user32.SendMessageW(hwnd, wm_seticon, 0, handle)
            user32.SendMessageW(hwnd, wm_seticon, 1, handle)
            _native_icon_handles.append(handle)
            logger.info("Applied native window icon")
    except Exception as exc:
        logger.warning(f"Could not apply native window icon: {exc}")


# ═══════════════════════════════════════════════════════════════════
#  PyWebView JS→Python API Bridge
# ═══════════════════════════════════════════════════════════════════

class Api:
    """
    JavaScript-callable API exposed to the frontend via window.pywebview.api.

    From React:  window.pywebview.api.select_dictionary()
    """

    def __init__(self, port: int):
        self._port = port
        self._api_base = f"http://127.0.0.1:{port}"

    def remember_startup_background(self, value):
        if isinstance(value, str) and re.fullmatch(r'#[0-9a-fA-F]{6}', value):
            try:
                if startup_background() != value:
                    STARTUP_BACKGROUND.write_text(value, encoding='ascii')
            except OSError:
                pass

    def select_dictionary(self) -> str:
        """Open Windows native file dialog to select a .mdx dictionary file.

        Returns the selected file path as a JSON string:
            {"path": "C:\\...\\dict.mdx"}
        or:
            {"cancelled": true}
        """
        import tkinter.filedialog
        import tkinter as tk

        logger.info("Api.select_dictionary() called from frontend")

        try:
            root = tk.Tk()
            root.withdraw()
            root.attributes("-topmost", True)

            filepath = tkinter.filedialog.askopenfilename(
                title="选择 MDX 词库文件",
                filetypes=[("MDX 词典文件", "*.mdx"), ("所有文件", "*.*")],
            )
            root.destroy()

            if filepath:
                logger.info(f"User selected: {filepath}")
                return json.dumps({"path": filepath})
            else:
                logger.info("User cancelled file selection")
                return json.dumps({"cancelled": True})
        except Exception as e:
            logger.error(f"File dialog error: {e}")
            return json.dumps({"error": str(e)})

    def import_progress(self, progress_json: str):
        """Receive import progress updates from the backend (called from frontend polling).

        The frontend doesn't directly call this — instead the backend SSE/progress
        is polled via the REST API. This method is reserved for future streaming.

        For now, progress is handled via the /api/dictionary/import/progress endpoint.
        """
        pass

    def play_audio(self, audio_json: str) -> str:
        """Play audio silently — no windows, no terminal, no popups.

        Priority:
          1. Local audio file (.wav/.mp3) via winsound (zero-window)
          2. Windows SAPI TTS via pyttsx3 (silent in-process engine)

        Args:
            audio_json: JSON with {"word": "apple", "accent": "us", "filepath": "..."}
        Returns: JSON {"ok": true, "source": "file"|"tts"}
        """
        try:
            data = json.loads(audio_json)

            # ── Priority 1: play local audio file ──
            filepath = data.get("filepath", "")
            if filepath and Path(filepath).exists():
                import winsound
                # Run in thread so it doesn't block the UI
                def _play_file():
                    try:
                        winsound.PlaySound(
                            filepath,
                            winsound.SND_FILENAME | winsound.SND_ASYNC,
                        )
                    except Exception:
                        pass
                threading.Thread(target=_play_file, daemon=True).start()
                logger.info(f"Audio file: {filepath}")
                return json.dumps({"ok": True, "source": "file"})

            # ── Priority 2: Silent Windows TTS (no popups, no terminal) ──
            word = data.get("word", "")
            # GUARD: strip URLs — never speak http://...
            if isinstance(word, str) and ("http://" in word or "https://" in word):
                logger.warning(f"URL detected in TTS word, stripping: {word}")
                from pathlib import Path as _Path
                word = _Path(word).name or word.split("/")[-1]
            accent = data.get("accent", "us")
            if word:
                logger.info(f"TTS WORD: {word}")
                self._speak_tts(word, accent)
                return json.dumps({"ok": True, "source": "tts"})

            return json.dumps({"ok": False, "error": "No word or filepath"})
        except Exception as e:
            logger.error(f"Audio error: {e}")
            return json.dumps({"ok": False, "error": str(e)})

    def _speak_tts(self, word: str, accent: str = "us"):
        """Silent Windows SAPI TTS — runs in-process, zero windows."""
        import pyttsx3

        def _speak():
            try:
                engine = pyttsx3.init()
                voices = engine.getProperty("voices")
                # Select voice by accent
                target = "zira" if accent == "us" else "hazel"
                for v in voices:
                    if target in v.name.lower():
                        engine.setProperty("voice", v.id)
                        break
                engine.setProperty("rate", 160)
                engine.say(word)
                engine.runAndWait()
            except Exception as e:
                logger.warning(f"TTS fallback failed: {e}")

        threading.Thread(target=_speak, daemon=True).start()

    def speak_word(self, word_json: str) -> str:
        """Legacy alias."""
        return self.play_audio(word_json)


# ═══════════════════════════════════════════════════════════════════
#  Main
# ═══════════════════════════════════════════════════════════════════

def main():
    import webview

    from frontend_assets import frontend_log
    backend = start_backend()
    from routers.account import automatic_tick
    backup_stop = threading.Event()

    def backup_worker():
        delay = 30
        while True:
            finishing = backup_stop.wait(delay)
            try:
                automatic_tick()
            except Exception as exc:
                logger.warning('Automatic progress backup deferred (%s)', type(exc).__name__)
            if finishing:
                return
            delay = 300

    worker = threading.Thread(target=backup_worker, daemon=True, name='WordMaster-CloudBackup')
    worker.start()
    url = f'http://127.0.0.1:{backend.port}/?wm-build={backend.build_id}&wm-instance={backend.instance_id}'
    try:
        icon_path = create_icon()
        frontend_log('page_load', url=url, build=backend.build_id, port=backend.port)
        window = webview.create_window(
            title='WordMaster', url=url, width=1200, height=800,
            min_size=(800, 600), resizable=True, fullscreen=False,
            easy_drag=True, background_color=startup_background(), text_select=False,
            js_api=Api(backend.port),
        )
        window.events.shown += lambda *_args: set_windows_window_icon(icon_path)
        import inspect
        options = dict(debug=False, http_server=False, private_mode=False,
                       storage_path=str(webview_storage_path(DATA_DIR)))
        if icon_path and 'icon' in inspect.signature(webview.start).parameters:
            options['icon'] = icon_path
        webview.start(**options)
    finally:
        backend.stop()
        backup_stop.set()
        worker.join(timeout=2)
        logger.info('WordMaster closed.')


if __name__ == "__main__":
    main()
