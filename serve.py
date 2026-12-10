from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from io import BytesIO
from json import dumps
from pathlib import Path

ROOT = Path(__file__).resolve().parent
ORIGIN = 'http://localhost:8765'
PUBLIC_FILES = {'/', '/index.html', '/styles.css', '/app.mjs', '/model.mjs', '/demo.mjs', '/print.mjs'}


def default_document_url(path):
    try:
        lines = path.read_text(encoding='utf-8').splitlines()
    except (OSError, UnicodeError):
        return ''
    for line in lines:
        key, separator, value = line.partition('=')
        if separator and key.strip() == 'RESUME_BUILDER_DEFAULT_DOC_URL':
            value = value.strip()
            if len(value) >= 2 and value[0] in {'"', "'"} and value[-1] == value[0]:
                value = value[1:-1]
            return value
    return ''


class ResumeServer(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def send_head(self):
        if self.headers.get('Host') not in {'localhost:8765', '127.0.0.1:8765'}:
            self.send_error(400, 'Open the builder at localhost:8765.')
            return None
        path = self.path.partition('?')[0]
        if path == '/config.json':
            body = dumps({'defaultDocUrl': default_document_url(ROOT / '.env')}).encode('utf-8')
            self.send_response(200)
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            return BytesIO(body)
        if path not in PUBLIC_FILES:
            self.send_error(404)
            return None
        return super().send_head()

    def end_headers(self):
        self.send_header('Cross-Origin-Opener-Policy', 'same-origin-allow-popups')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Referrer-Policy', 'no-referrer')
        self.send_header('Cache-Control', 'no-store')
        self.send_header(
            'Content-Security-Policy',
            "default-src 'self'; script-src 'self' https://accounts.google.com/gsi/; "
            "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/; "
            "connect-src 'self' https://accounts.google.com/gsi/ https://docs.googleapis.com; "
            "frame-src https://accounts.google.com/gsi/; img-src 'self' data: https://*.googleusercontent.com; "
            "base-uri 'none'; object-src 'none'; form-action 'self'; frame-ancestors 'none'",
        )
        super().end_headers()

    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, '.mjs': 'text/javascript'}


if __name__ == '__main__':
    with ThreadingHTTPServer(('127.0.0.1', 8765), ResumeServer) as server:
        print(f'Resume Builder is ready at {ORIGIN}', flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
