"""Run the API on your computer against DynamoDB Local (no AWS account needed).

    docker run -d -p 8000:8000 amazon/dynamodb-local
    cd backend && pip install -r requirements-dev.txt
    python dev_server.py                     # API on http://localhost:8787, creates the tables
    python scripts/import_directory.py ../data/private/family-list-extracted.json --endpoint http://localhost:8000
    # frontend/: NEXT_PUBLIC_API_URL=http://localhost:8787 npm run dev

Login codes are printed in this terminal instead of being sent by SMS.
"""
import json
import os
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qsl, urlsplit

os.environ.setdefault("DYNAMODB_ENDPOINT", "http://localhost:8000")
os.environ.setdefault("AWS_DEFAULT_REGION", "ap-south-1")
os.environ["AWS_ACCESS_KEY_ID"] = "local"  # never real keys against the local database
os.environ["AWS_SECRET_ACCESS_KEY"] = "local"
os.environ["SMS_DRY_RUN"] = "true"
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "src"))

from handlers import api, common  # noqa: E402

ORIGIN = os.environ.get("ALLOWED_ORIGIN", "http://localhost:3000")


def ensure_tables():
    db = common.dynamodb()
    existing = {t.name for t in db.tables.all()}
    for name in (common.DIRECTORY_TABLE, common.APP_TABLE):
        if name not in existing:
            db.create_table(TableName=name, BillingMode="PAY_PER_REQUEST",
                            AttributeDefinitions=[{"AttributeName": "pk", "AttributeType": "S"},
                                                  {"AttributeName": "sk", "AttributeType": "S"}],
                            KeySchema=[{"AttributeName": "pk", "KeyType": "HASH"},
                                       {"AttributeName": "sk", "KeyType": "RANGE"}])
            print("created table", name)


class H(BaseHTTPRequestHandler):
    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", ORIGIN)
        self.send_header("Access-Control-Allow-Headers", "content-type, authorization")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")

    def do_OPTIONS(self):  # noqa: N802
        self.send_response(204)
        self._cors()
        self.end_headers()

    def _handle(self, method):
        url = urlsplit(self.path)
        n = int(self.headers.get("content-length") or 0)
        event = {
            "rawPath": url.path,
            "requestContext": {"http": {"method": method, "path": url.path, "sourceIp": self.client_address[0]}},
            "headers": {k.lower(): v for k, v in self.headers.items()},
            "queryStringParameters": dict(parse_qsl(url.query)) or None,
            "body": self.rfile.read(n).decode() if n else None,
        }
        r = api.handler(event)
        self.send_response(r["statusCode"])
        self._cors()
        for k, v in (r.get("headers") or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write((r.get("body") or "").encode())

    def do_GET(self):  # noqa: N802
        self._handle("GET")

    def do_POST(self):  # noqa: N802
        self._handle("POST")


if __name__ == "__main__":
    ensure_tables()
    port = int(os.environ.get("PORT", "8787"))
    print(f"API on http://localhost:{port} (DynamoDB at {os.environ['DYNAMODB_ENDPOINT']})")
    ThreadingHTTPServer(("", port), H).serve_forever()
